-- Fase 3: scrims entre equipos.
-- El porqué de cada decisión está en docs/modelo-base-datos.md (D18).

-- ---------------------------------------------------------------------------
-- Tabla
-- ---------------------------------------------------------------------------

-- "Jugada" la pone la tarea 3 horas después del inicio: hasta entonces se
-- puede cancelar si el rival no se presentó.
create table public.scrims (
  id bigint generated always as identity primary key,
  equipo_anfitrion_id bigint not null references public.equipos (id),
  equipo_rival_id bigint references public.equipos (id),
  inicio_en timestamptz not null,
  formato text not null,
  servidor text not null default 'LAN',
  rango_min_id smallint references public.rangos (id),
  rango_max_id smallint references public.rangos (id),
  estado text not null default 'disponible',
  cancelada_en timestamptz,
  -- Nulo si la canceló la tarea al llegar la hora.
  cancelada_por uuid references public.perfiles (id),
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint scrims_formato_ck check (formato in ('BO1', 'BO3', 'BO5')),
  constraint scrims_servidor_ck check (servidor in ('LAN')),
  -- Solo informativos [S25].
  constraint scrims_rangos_ck check (rango_min_id <= rango_max_id),
  constraint scrims_estado_ck
    check (estado in ('disponible', 'tomada', 'confirmada', 'jugada', 'cancelada')),
  constraint scrims_rival_ck check (equipo_rival_id <> equipo_anfitrion_id),
  -- Al cancelarse conserva al rival que tenía, si tenía.
  constraint scrims_estado_rival_ck check (
    case estado
      when 'disponible' then equipo_rival_id is null
      when 'cancelada' then true
      else equipo_rival_id is not null
    end
  ),
  constraint scrims_cancelada_ck check (
    (estado = 'cancelada') = (cancelada_en is not null)
    and (cancelada_por is null or estado = 'cancelada')
  )
);
-- La lista pública.
create index scrims_disponibles_ix
  on public.scrims (servidor, inicio_en) where estado = 'disponible';
-- La tarea que las cierra.
create index scrims_pendientes_ix
  on public.scrims (inicio_en) where estado in ('disponible', 'tomada', 'confirmada');
create index scrims_equipo_anfitrion_id_ix on public.scrims (equipo_anfitrion_id);
create index scrims_equipo_rival_id_ix on public.scrims (equipo_rival_id);
create index scrims_rango_min_id_ix on public.scrims (rango_min_id);
create index scrims_rango_max_id_ix on public.scrims (rango_max_id);
create index scrims_cancelada_por_ix on public.scrims (cancelada_por);
create index scrims_creado_por_ix on public.scrims (creado_por);

create trigger scrims_actualizado_en before update on public.scrims
  for each row execute function privado.fijar_actualizado_en();

-- Una scrim se apunta; el aviso dice qué pasó, porque el estado cambia.
alter table public.notificaciones
  add column scrim_id bigint references public.scrims (id),
  drop constraint notificaciones_tipo_ck,
  drop constraint notificaciones_datos_ck,
  add constraint notificaciones_tipo_ck check (tipo in (
    'riot_vinculada', 'riot_fallida', 'invitacion_equipo', 'inscripcion_torneo',
    'scrim_tomada', 'scrim_confirmada', 'scrim_rechazada', 'scrim_cancelada')),
  add constraint notificaciones_datos_ck check (
    (tipo = 'invitacion_equipo') = (invitacion_id is not null)
    and (tipo in ('riot_vinculada', 'riot_fallida')) = (riot_id is not null)
    and (tipo = 'inscripcion_torneo') = (inscripcion_jugador_id is not null)
    and (tipo like 'scrim\_%') = (scrim_id is not null)
  );
create index notificaciones_scrim_id_ix on public.notificaciones (scrim_id);

-- ---------------------------------------------------------------------------
-- Avisos. Con trigger porque cancelan tanto cancelar_scrim como
-- disolver_equipo y la tarea.
-- ---------------------------------------------------------------------------

create function privado.capitan_de(p_equipo_id bigint) returns uuid
language sql stable set search_path = '' as $$
  select j.perfil_id from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.es_capitan and j.salida_en is null;
$$;

-- Al capitán del otro equipo; nunca a quien la canceló ni si la canceló la
-- tarea. Responder o cerrar una tomada marca su aviso como leído.
create function privado.avisar_scrim() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.estado = 'tomada' then
    update public.notificaciones n set leida_en = now()
    where n.scrim_id = new.id and n.tipo = 'scrim_tomada' and n.leida_en is null;
  end if;

  insert into public.notificaciones (perfil_id, tipo, scrim_id)
  select c.perfil_id, a.tipo, new.id
  from (values
    (new.estado = 'tomada', new.equipo_anfitrion_id, 'scrim_tomada'),
    (new.estado = 'confirmada', new.equipo_rival_id, 'scrim_confirmada'),
    (old.estado = 'tomada' and new.estado = 'disponible', old.equipo_rival_id,
      'scrim_rechazada'),
    (new.estado = 'cancelada' and new.cancelada_por is not null,
      new.equipo_anfitrion_id, 'scrim_cancelada'),
    (new.estado = 'cancelada' and new.cancelada_por is not null,
      new.equipo_rival_id, 'scrim_cancelada')
  ) a (aplica, equipo_id, tipo)
  cross join lateral (select privado.capitan_de(a.equipo_id) as perfil_id) c
  where a.aplica and c.perfil_id is not null
    and c.perfil_id is distinct from new.cancelada_por;
  return null;
end;
$$;

create trigger scrims_avisar
  after update of estado on public.scrims
  for each row when (old.estado is distinct from new.estado)
  execute function privado.avisar_scrim();

-- ---------------------------------------------------------------------------
-- Funciones del capitán. Orden de bloqueo: perfil propio -> equipo -> scrim.
-- ---------------------------------------------------------------------------

create function privado.publicar_scrim(
  p_equipo_id bigint, p_inicio_en timestamptz, p_formato text,
  p_rango_min_id smallint default null, p_rango_max_id smallint default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_scrim_id bigint;
begin
  if p_inicio_en is null or p_inicio_en <= now() then
    raise exception 'La scrim debe empezar en el futuro';
  end if;

  insert into public.scrims (
    equipo_anfitrion_id, inicio_en, formato, rango_min_id, rango_max_id, creado_por
  ) values (
    p_equipo_id, p_inicio_en, p_formato, p_rango_min_id, p_rango_max_id, v_perfil_id
  )
  returning id into v_scrim_id;
  return v_scrim_id;
end;
$$;

-- Un solo UPDATE que exige "disponible": si dos equipos llegan a la vez, el
-- segundo espera, ya no la encuentra disponible y recibe el error.
create function privado.aceptar_scrim(p_scrim_id bigint, p_equipo_id bigint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);

  update public.scrims s set estado = 'tomada', equipo_rival_id = p_equipo_id
  where s.id = p_scrim_id and s.estado = 'disponible' and s.inicio_en > now()
    and s.equipo_anfitrion_id <> p_equipo_id;
  if not found then
    perform 1 from public.scrims s
    where s.id = p_scrim_id and s.equipo_anfitrion_id = p_equipo_id;
    if found then
      raise exception 'No puedes aceptar una scrim de tu propio equipo';
    end if;
    raise exception 'La scrim ya no está disponible';
  end if;
end;
$$;

-- El anfitrión confirma o rechaza; al rechazar, vuelve a estar disponible.
create function privado.responder_scrim(p_scrim_id bigint, p_aceptar boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_anfitrion_id bigint;
begin
  if p_aceptar is null then
    raise exception 'Falta la respuesta';
  end if;
  select s.equipo_anfitrion_id into v_anfitrion_id
  from public.scrims s where s.id = p_scrim_id;
  if not found then
    raise exception 'La scrim no existe';
  end if;
  -- El anfitrión nunca cambia.
  perform privado.bloquear_equipo_como_capitan(v_anfitrion_id);

  update public.scrims s set
    estado = case when p_aceptar then 'confirmada' else 'disponible' end,
    equipo_rival_id = case when p_aceptar then s.equipo_rival_id end
  where s.id = p_scrim_id and s.estado = 'tomada' and s.inicio_en > now();
  if not found then
    raise exception 'La scrim ya no espera respuesta';
  end if;
end;
$$;

-- Cualquiera de los dos capitanes, hasta que se juega. Un admin, con motivo y
-- auditado.
create function privado.cancelar_scrim(p_scrim_id bigint, p_motivo text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_antes public.scrims;
  v_despues public.scrims;
  v_equipo_id bigint;
begin
  select s.* into v_antes from public.scrims s where s.id = p_scrim_id;
  if not found then
    raise exception 'La scrim no existe';
  end if;
  select e into v_equipo_id
  from unnest(array[v_antes.equipo_anfitrion_id, v_antes.equipo_rival_id]) e
  where e in (select privado.equipos_que_capitaneo())
  limit 1;

  if v_equipo_id is not null then
    perform privado.bloquear_equipo_como_capitan(v_equipo_id);
  elsif privado.es_admin() then
    if coalesce(btrim(p_motivo), '') = '' then
      raise exception 'El motivo es obligatorio';
    end if;
  else
    raise exception 'Solo un capitán de la scrim puede hacer esto' using errcode = '42501';
  end if;

  -- El rival pudo cambiar mientras tanto: se vuelve a exigir aquí.
  update public.scrims s
  set estado = 'cancelada', cancelada_en = now(), cancelada_por = v_perfil_id
  where s.id = p_scrim_id and s.estado in ('disponible', 'tomada', 'confirmada')
    and (v_equipo_id is null or v_equipo_id in (s.equipo_anfitrion_id, s.equipo_rival_id))
  returning s.* into v_despues;
  if not found then
    raise exception 'La scrim ya no se puede cancelar';
  end if;

  if v_equipo_id is null then
    insert into privado.auditoria
      (actor_id, accion, tabla, registro_id, antes, despues, motivo)
    values (v_perfil_id, 'cancelar_scrim', 'scrims', p_scrim_id::text,
      to_jsonb(v_antes), to_jsonb(v_despues), btrim(p_motivo));
  end if;
end;
$$;

-- El otro capitán y su Discord, que Supabase guarda al entrar con Discord
-- [S27]. Solo para los capitanes de una scrim confirmada o jugada; a los demás
-- no les devuelve nada.
create function privado.contacto_scrim(p_scrim_id bigint)
returns table (nombre_usuario text, discord_usuario text, discord_id text)
language sql stable security definer set search_path = '' as $$
  select p.nombre_usuario, i.identity_data ->> 'full_name', i.provider_id
  from public.scrims s
  cross join lateral (
    select case
      when s.equipo_anfitrion_id in (select privado.equipos_que_capitaneo())
        then s.equipo_rival_id
      when s.equipo_rival_id in (select privado.equipos_que_capitaneo())
        then s.equipo_anfitrion_id
    end as equipo_id
  ) o
  join public.perfiles p on p.id = privado.capitan_de(o.equipo_id)
  left join auth.identities i on i.user_id = p.id and i.provider = 'discord'
  where s.id = p_scrim_id and s.estado in ('confirmada', 'jugada');
$$;

-- ---------------------------------------------------------------------------
-- Tarea: cada minuto. SKIP LOCKED: si alguien la está cambiando, se revisa
-- después.
-- ---------------------------------------------------------------------------

create function privado.cerrar_scrims_pasadas() returns void
language sql set search_path = '' as $$
  update public.scrims s set
    estado = case when s.estado = 'confirmada' then 'jugada' else 'cancelada' end,
    cancelada_en = case when s.estado = 'confirmada' then null else now() end
  where s.id in (
    select b.id from public.scrims b
    where (b.estado in ('disponible', 'tomada') and b.inicio_en <= now())
      or (b.estado = 'confirmada' and b.inicio_en <= now() - interval '3 hours')
    for update skip locked
  );
$$;

-- ---------------------------------------------------------------------------
-- Lo que cambia en funciones anteriores. create or replace conserva permisos.
-- ---------------------------------------------------------------------------

-- Cancela sus scrims antes de cerrar el roster, para avisar al otro capitán.
create or replace function privado.disolver_equipo(p_equipo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
begin
  if privado.tiene_inscripcion_activa(p_equipo_id, null) then
    raise exception 'El equipo está inscrito en un torneo que no ha terminado';
  end if;

  update public.scrims s
  set estado = 'cancelada', cancelada_en = now(), cancelada_por = v_capitan_id
  where s.id in (
    select b.id from public.scrims b
    where p_equipo_id in (b.equipo_anfitrion_id, b.equipo_rival_id)
      and b.estado in ('disponible', 'tomada', 'confirmada')
    order by b.id
    for update
  );

  update public.invitaciones_equipos i
  set estado = 'cancelada', respondida_en = now()
  where i.equipo_id = p_equipo_id and i.estado = 'pendiente';

  update public.jugadores_equipos j
  set salida_en = clock_timestamp(), salida_por = v_capitan_id
  where j.equipo_id = p_equipo_id and j.salida_en is null;

  update public.equipos e set disuelto_en = now() where e.id = p_equipo_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

create function public.publicar_scrim(
  p_equipo_id bigint, p_inicio_en timestamptz, p_formato text,
  p_rango_min_id smallint default null, p_rango_max_id smallint default null
) returns bigint
language sql security invoker set search_path = ''
as $$
  select privado.publicar_scrim(
    p_equipo_id, p_inicio_en, p_formato, p_rango_min_id, p_rango_max_id);
$$;

create function public.aceptar_scrim(p_scrim_id bigint, p_equipo_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.aceptar_scrim(p_scrim_id, p_equipo_id); $$;

create function public.responder_scrim(p_scrim_id bigint, p_aceptar boolean) returns void
language sql security invoker set search_path = ''
as $$ select privado.responder_scrim(p_scrim_id, p_aceptar); $$;

create function public.cancelar_scrim(p_scrim_id bigint, p_motivo text default null)
returns void
language sql security invoker set search_path = ''
as $$ select privado.cancelar_scrim(p_scrim_id, p_motivo); $$;

create function public.contacto_scrim(p_scrim_id bigint)
returns table (nombre_usuario text, discord_usuario text, discord_id text)
language sql stable security invoker set search_path = ''
as $$ select * from privado.contacto_scrim(p_scrim_id); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13)
-- ---------------------------------------------------------------------------

revoke all on public.scrims from public, anon, authenticated, service_role;
grant select on public.scrims to anon, authenticated, service_role;

revoke execute on function
  privado.capitan_de(bigint),
  privado.avisar_scrim(),
  privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint),
  privado.aceptar_scrim(bigint, bigint),
  privado.responder_scrim(bigint, boolean),
  privado.cancelar_scrim(bigint, text),
  privado.contacto_scrim(bigint),
  privado.cerrar_scrims_pasadas(),
  public.publicar_scrim(bigint, timestamptz, text, smallint, smallint),
  public.aceptar_scrim(bigint, bigint),
  public.responder_scrim(bigint, boolean),
  public.cancelar_scrim(bigint, text),
  public.contacto_scrim(bigint)
from public, anon, authenticated, service_role;

grant execute on function
  privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint),
  privado.aceptar_scrim(bigint, bigint),
  privado.responder_scrim(bigint, boolean),
  privado.cancelar_scrim(bigint, text),
  privado.contacto_scrim(bigint),
  public.publicar_scrim(bigint, timestamptz, text, smallint, smallint),
  public.aceptar_scrim(bigint, bigint),
  public.responder_scrim(bigint, boolean),
  public.cancelar_scrim(bigint, text),
  public.contacto_scrim(bigint)
to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: las disponibles son públicas; las demás, de sus capitanes y del admin.
-- ---------------------------------------------------------------------------

alter table public.scrims enable row level security;

create policy scrims_leer_disponibles on public.scrims
  for select to anon using (estado = 'disponible');
create policy scrims_leer on public.scrims
  for select to authenticated
  using (
    estado = 'disponible'
    or equipo_anfitrion_id in (select privado.equipos_que_capitaneo())
    or equipo_rival_id in (select privado.equipos_que_capitaneo())
    or (select privado.es_admin())
  );

-- ---------------------------------------------------------------------------
-- Tarea (UTC)
-- ---------------------------------------------------------------------------

select cron.schedule('cerrar_scrims', '* * * * *', 'select privado.cerrar_scrims_pasadas()');
