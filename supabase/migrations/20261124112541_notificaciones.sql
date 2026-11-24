-- Notificaciones dentro de la plataforma.
-- El porqué de cada decisión está en docs/modelo-base-datos.md (D14 y D15).

create extension if not exists pg_cron with schema pg_catalog;

-- ---------------------------------------------------------------------------
-- Tabla
-- ---------------------------------------------------------------------------

-- Sin creado_por: las crea la base. Una invitación solo se apunta; su equipo y
-- su estado se leen de invitaciones_equipos.
create table public.notificaciones (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.perfiles (id),
  tipo text not null,
  invitacion_id bigint references public.invitaciones_equipos (id),
  riot_id text,
  creado_en timestamptz not null default now(),
  leida_en timestamptz,
  constraint notificaciones_invitacion_id_uk unique (invitacion_id),
  constraint notificaciones_tipo_ck
    check (tipo in ('riot_vinculada', 'riot_fallida', 'invitacion_equipo')),
  -- Nombre de 16, # y etiqueta de 5.
  constraint notificaciones_riot_id_ck check (char_length(riot_id) between 3 and 22),
  constraint notificaciones_datos_ck check (
    (tipo = 'invitacion_equipo') = (invitacion_id is not null)
    and (tipo in ('riot_vinculada', 'riot_fallida')) = (riot_id is not null)
  )
);

-- La lista y la FK.
create index notificaciones_perfil_id_ix on public.notificaciones (perfil_id, id desc);
-- El contador del encabezado.
create index notificaciones_sin_leer_ix
  on public.notificaciones (perfil_id) where leida_en is null;

alter table public.notificaciones enable row level security;

create policy notificaciones_leer on public.notificaciones
  for select to authenticated using (perfil_id = (select auth.uid()));

-- Cuándo se dio por fallida: es el hecho que se avisa, una sola vez.
alter table privado.verificaciones_riot
  add column fallida_en timestamptz,
  add constraint verificaciones_riot_fallida_ck
    check (fallida_en is null or puuid is not null);

-- ---------------------------------------------------------------------------
-- Avisos. Con triggers porque varias funciones producen el mismo hecho.
-- ---------------------------------------------------------------------------

-- Responder, cancelar, disolver el equipo y anonimizar resuelven la invitación.
create function privado.avisar_invitacion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- Espera a una anonimización en curso, para no avisar a un perfil borrado.
    perform privado.exigir_perfil_activo(new.perfil_id);
    insert into public.notificaciones (perfil_id, tipo, invitacion_id)
    values (new.perfil_id, 'invitacion_equipo', new.id);
  else
    update public.notificaciones n set leida_en = now()
    where n.invitacion_id = new.id and n.leida_en is null;
  end if;
  return null;
end;
$$;

create trigger invitaciones_equipos_avisar
  after insert on public.invitaciones_equipos
  for each row execute function privado.avisar_invitacion();
create trigger invitaciones_equipos_resolver
  after update of estado on public.invitaciones_equipos
  for each row when (old.estado = 'pendiente' and new.estado <> 'pendiente')
  execute function privado.avisar_invitacion();

-- No bloquea el perfil: la anonimización lo bloquea antes que la verificación y
-- en el orden contrario se trabarían. Por eso borra los avisos al final.
create function privado.avisar_fallo_riot() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.notificaciones (perfil_id, tipo, riot_id)
  values (new.perfil_id, 'riot_fallida', new.nombre_juego || '#' || new.etiqueta);
  return null;
end;
$$;

create trigger verificaciones_riot_avisar
  after update of fallida_en on privado.verificaciones_riot
  for each row when (old.fallida_en is null and new.fallida_en is not null)
  execute function privado.avisar_fallo_riot();

-- ---------------------------------------------------------------------------
-- Marcar como leídas
-- ---------------------------------------------------------------------------

create function privado.marcar_notificacion_leida(p_notificacion_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  update public.notificaciones n set leida_en = now()
  where n.id = p_notificacion_id and n.perfil_id = v_perfil_id and n.leida_en is null;
end;
$$;

-- Hasta la última que vio: una que llegue mientras tanto sigue sin leer.
create function privado.marcar_notificaciones_leidas(p_hasta_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  update public.notificaciones n set leida_en = now()
  where n.perfil_id = v_perfil_id and n.id <= p_hasta_id and n.leida_en is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Fallo de una verificación de Riot
-- ---------------------------------------------------------------------------

-- El servidor la llama después de cada comprobación que no vinculó; antes del
-- reintento no hace nada. Con el puuid, una respuesta vieja no cierra otra.
create function privado.fallar_verificacion_riot(p_perfil_id uuid, p_puuid text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil_activo(p_perfil_id);

  update privado.verificaciones_riot v set fallida_en = now()
  where v.perfil_id = p_perfil_id and v.puuid = p_puuid
    and v.comprobaciones >= 2 and v.fallida_en is null;
end;
$$;

-- Cada minuto. SKIP LOCKED: si alguien la está vinculando, se revisa después.
create function privado.cerrar_verificaciones_riot_vencidas() returns void
language sql set search_path = '' as $$
  update privado.verificaciones_riot v set fallida_en = now()
  where v.perfil_id in (
    select b.perfil_id from privado.verificaciones_riot b
    where b.vence_en <= now() and b.fallida_en is null
    for update skip locked
  );
$$;

create or replace function privado.limpiar_verificacion_riot(p_perfil_id uuid)
returns void
language sql set search_path = '' as $$
  update privado.verificaciones_riot v
  set puuid = null, nombre_juego = null, etiqueta = null, region = null,
      icono_id = null, comprobaciones = null, siguiente_en = null, vence_en = null,
      fallida_en = null
  where v.perfil_id = p_perfil_id;
$$;

create or replace function privado.iniciar_verificacion_riot(
  p_perfil_id uuid, p_puuid text, p_nombre_juego text, p_etiqueta text,
  p_region text, p_icono_actual integer
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil_activo(p_perfil_id);

  if p_icono_actual is null then
    raise exception 'Falta el ícono actual';
  end if;
  perform 1 from public.cuentas_riot c where c.perfil_id = p_perfil_id;
  if found then
    raise exception 'Desvincula tu cuenta actual antes de agregar otra';
  end if;
  -- Aviso temprano; lo garantiza vincular_cuenta_riot.
  perform 1 from public.cuentas_riot c
  where c.puuid = p_puuid and c.perfil_id is not null;
  if found then
    raise exception 'Esa cuenta de Riot ya está vinculada a otro perfil';
  end if;

  update privado.verificaciones_riot v
  set puuid = p_puuid, nombre_juego = p_nombre_juego, etiqueta = p_etiqueta,
      region = p_region, comprobaciones = 0, fallida_en = null,
      siguiente_en = now() + interval '6 minutes',
      vence_en = now() + interval '10 minutes',
      icono_id = (
        select i from generate_series(0, 28) i
        where i <> p_icono_actual order by random() limit 1
      )
  where v.perfil_id = p_perfil_id;
  if not found then
    raise exception 'Falta registrar el intento';
  end if;
end;
$$;

-- Gastar el reintento ya no es fallar: Riot todavía no responde.
create or replace function privado.leer_verificacion_riot(p_perfil_id uuid)
returns table (
  nombre_juego text, etiqueta text, icono_id smallint, comprobaciones smallint,
  siguiente_en timestamptz, espera_s integer, fallida boolean
)
language sql stable security definer set search_path = '' as $$
  select v.nombre_juego, v.etiqueta, v.icono_id, v.comprobaciones, v.siguiente_en,
    case when e.fallida or v.comprobaciones >= 2 then 0
      else greatest(0, ceil(extract(epoch from v.siguiente_en - now())))::int end,
    e.fallida
  from privado.verificaciones_riot v
  cross join lateral (
    select v.fallida_en is not null or v.vence_en <= now() as fallida
  ) e
  where v.perfil_id = p_perfil_id and v.puuid is not null;
$$;

-- Con ícono exige la verificación comprobada y sin cerrar: así una respuesta
-- tardía no vincula después de avisar que falló.
create or replace function privado.vincular_cuenta_riot(
  p_perfil_id uuid, p_puuid text, p_nombre_juego text, p_etiqueta text,
  p_region text, p_rango_id smallint, p_metodo text
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_cuenta_id bigint;
  v_anterior uuid;
begin
  perform privado.exigir_perfil_activo(p_perfil_id);

  if p_metodo = 'icono' then
    perform 1 from privado.verificaciones_riot v
    where v.perfil_id = p_perfil_id and v.puuid = p_puuid
      and v.comprobaciones > 0 and v.fallida_en is null
    for update;
    if not found then
      raise exception 'La verificación ya no está pendiente';
    end if;
  end if;

  select c.perfil_id into v_anterior
  from public.cuentas_riot c where c.puuid = p_puuid for update;

  insert into public.cuentas_riot as c (
    perfil_id, puuid, nombre_juego, etiqueta, region, rango_id,
    rango_actualizado_en, verificada_en, metodo_verificacion, creado_por
  ) values (
    p_perfil_id, p_puuid, p_nombre_juego, p_etiqueta, p_region, p_rango_id,
    now(), now(), p_metodo, p_perfil_id
  )
  on conflict (puuid) do update set
    perfil_id = excluded.perfil_id,
    nombre_juego = excluded.nombre_juego,
    etiqueta = excluded.etiqueta,
    region = excluded.region,
    rango_id = excluded.rango_id,
    rango_actualizado_en = now(),
    verificada_en = now(),
    metodo_verificacion = excluded.metodo_verificacion
  where c.perfil_id is null or c.perfil_id = excluded.perfil_id
  returning c.id into v_cuenta_id;

  if v_cuenta_id is null then
    raise exception 'Esa cuenta de Riot ya está vinculada a otro perfil';
  end if;

  perform privado.limpiar_verificacion_riot(p_perfil_id);

  if v_anterior is distinct from p_perfil_id then
    insert into privado.auditoria (actor_id, accion, tabla, registro_id, despues)
    values (p_perfil_id, 'vincular', 'cuentas_riot', v_cuenta_id::text,
      jsonb_build_object('perfil_id', p_perfil_id, 'metodo', p_metodo));
    insert into public.notificaciones (perfil_id, tipo, riot_id)
    values (p_perfil_id, 'riot_vinculada', p_nombre_juego || '#' || p_etiqueta);
  end if;
  return v_cuenta_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Borrado
-- ---------------------------------------------------------------------------

create function privado.borrar_notificaciones_viejas() returns void
language sql set search_path = '' as $$
  delete from public.notificaciones n where n.creado_en < now() - interval '90 days';
$$;

create or replace function privado.anonimizar_perfil(p_perfil_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_equipo_id bigint;
begin
  -- Bloquea el perfil primero: nadie puede unirlo a un equipo mientras tanto.
  perform 1 from public.perfiles p
  where p.id = p_perfil_id and p.anonimizado_en is null
  for no key update;
  if not found then
    raise exception 'El perfil no existe o ya está anonimizado';
  end if;

  for v_equipo_id in
    select j.equipo_id from public.jugadores_equipos j
    where j.perfil_id = p_perfil_id and j.salida_en is null
    order by j.equipo_id
  loop
    perform privado.bloquear_equipo(v_equipo_id);
    perform 1 from public.jugadores_equipos j
    where j.equipo_id = v_equipo_id and j.perfil_id = p_perfil_id
      and j.es_capitan and j.salida_en is null;
    if found then
      raise exception 'Transfiere la capitanía o disuelve tus equipos antes';
    end if;
    update public.jugadores_equipos j
    set salida_en = clock_timestamp(), salida_por = p_perfil_id
    where j.equipo_id = v_equipo_id and j.perfil_id = p_perfil_id
      and j.salida_en is null;
  end loop;

  update public.invitaciones_equipos i
  set estado = 'cancelada', respondida_en = now()
  where i.perfil_id = p_perfil_id and i.estado = 'pendiente';

  update public.perfiles p
  set nombre_usuario = 'eliminado_' || substr(md5(gen_random_uuid()::text), 1, 12),
      anonimizado_en = now()
  where p.id = p_perfil_id;

  perform privado.soltar_cuenta_riot(p_perfil_id, null);

  update privado.roles_plataforma r
  set revocado_en = now()
  where r.perfil_id = p_perfil_id and r.revocado_en is null;

  -- Al final: soltar la cuenta espera a quien esté cerrando la verificación.
  delete from public.notificaciones n where n.perfil_id = p_perfil_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

create function public.marcar_notificacion_leida(p_notificacion_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.marcar_notificacion_leida(p_notificacion_id); $$;

create function public.marcar_notificaciones_leidas(p_hasta_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.marcar_notificaciones_leidas(p_hasta_id); $$;

create function public.fallar_verificacion_riot(p_perfil_id uuid, p_puuid text)
returns void
language sql security invoker set search_path = ''
as $$ select privado.fallar_verificacion_riot(p_perfil_id, p_puuid); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13). Primero se quita todo; luego se concede lo mínimo.
-- create or replace conserva los permisos anteriores.
-- ---------------------------------------------------------------------------

revoke all on public.notificaciones from public, anon, authenticated, service_role;
grant select on public.notificaciones to authenticated;

revoke execute on function
  privado.avisar_invitacion(),
  privado.avisar_fallo_riot(),
  privado.marcar_notificacion_leida(bigint),
  privado.marcar_notificaciones_leidas(bigint),
  privado.fallar_verificacion_riot(uuid, text),
  privado.cerrar_verificaciones_riot_vencidas(),
  privado.borrar_notificaciones_viejas(),
  public.marcar_notificacion_leida(bigint),
  public.marcar_notificaciones_leidas(bigint),
  public.fallar_verificacion_riot(uuid, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.marcar_notificacion_leida(bigint),
  privado.marcar_notificaciones_leidas(bigint),
  public.marcar_notificacion_leida(bigint),
  public.marcar_notificaciones_leidas(bigint)
to authenticated;

grant execute on function
  privado.fallar_verificacion_riot(uuid, text),
  public.fallar_verificacion_riot(uuid, text)
to service_role;

-- ---------------------------------------------------------------------------
-- Tareas (UTC). pg_cron guarda cada ejecución y no las borra solo.
-- ---------------------------------------------------------------------------

select cron.schedule('cerrar_verificaciones_riot', '* * * * *',
  'select privado.cerrar_verificaciones_riot_vencidas()');
select cron.schedule('borrar_notificaciones', '0 9 * * *',
  'select privado.borrar_notificaciones_viejas()');
select cron.schedule('borrar_ejecuciones_cron', '0 9 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
