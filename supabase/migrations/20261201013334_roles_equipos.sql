-- Propietario y manager (decidido con Carlos, 30 nov 2026).
--
-- - Propietario: uno por equipo. Hace todo; solo él disuelve el equipo y pasa
--   la propiedad. Puede jugar (titular o suplente) o no (staff).
-- - Manager: administra el equipo (invita, expulsa, cambia roles, inscribe,
--   reporta, scrims, datos, nombra o quita managers), pero no toca al
--   propietario.
-- - Capitán (es_capitan): etiqueta de quién dirige en partida. Sin poderes de
--   administración, pero reporta resultados.
-- - El premio va al propietario mientras no haya pagos integrados.
--
-- Los nombres "capitan" de las funciones auxiliares se conservan para no
-- reescribir todas las que las usan; desde aquí "capitanear" un equipo
-- significa administrarlo: ser su propietario o su manager.

alter table public.jugadores_equipos
  add column cargo text,
  add constraint jugadores_equipos_cargo_ck check (cargo in ('propietario', 'manager'));

-- Los capitanes de hasta hoy hacían todo: pasan a ser los propietarios.
update public.jugadores_equipos set cargo = 'propietario' where es_capitan;

create unique index jugadores_equipos_propietario_uk
  on public.jugadores_equipos (equipo_id) where cargo = 'propietario' and salida_en is null;

-- ---------------------------------------------------------------------------
-- Quién administra y quién reporta
-- ---------------------------------------------------------------------------

-- Equipos activos que el usuario administra: propietario o manager.
create or replace function privado.equipos_que_capitaneo() returns setof bigint
language sql stable security definer set search_path = '' as $$
  select j.equipo_id
  from public.jugadores_equipos j
  join public.equipos e on e.id = j.equipo_id
  join public.perfiles p on p.id = j.perfil_id
  where j.perfil_id = (select auth.uid())
    and j.cargo is not null
    and j.salida_en is null
    and e.disuelto_en is null
    and p.anonimizado_en is null;
$$;

-- Los que administra, más los que capitanea en partida: puede reportar.
create function privado.equipos_que_reporto() returns setof bigint
language sql stable security definer set search_path = '' as $$
  select j.equipo_id
  from public.jugadores_equipos j
  join public.equipos e on e.id = j.equipo_id
  join public.perfiles p on p.id = j.perfil_id
  where j.perfil_id = (select auth.uid())
    and (j.cargo is not null or j.es_capitan)
    and j.salida_en is null
    and e.disuelto_en is null
    and p.anonimizado_en is null;
$$;

-- Bloquea el equipo y después revisa el cargo, para no leer un dato viejo.
create or replace function privado.bloquear_equipo_como_capitan(p_equipo_id bigint) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  perform privado.bloquear_equipo(p_equipo_id);
  perform 1 from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.perfil_id = v_perfil_id
    and j.cargo is not null and j.salida_en is null;
  if not found then
    raise exception 'Solo el propietario o un manager pueden hacer esto' using errcode = '42501';
  end if;
  return v_perfil_id;
end;
$$;

create function privado.bloquear_equipo_como_propietario(p_equipo_id bigint) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  perform privado.bloquear_equipo(p_equipo_id);
  perform 1 from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.perfil_id = v_perfil_id
    and j.cargo = 'propietario' and j.salida_en is null;
  if not found then
    raise exception 'Solo el propietario puede hacer esto' using errcode = '42501';
  end if;
  return v_perfil_id;
end;
$$;

create function privado.propietario_de(p_equipo_id bigint) returns uuid
language sql stable set search_path = '' as $$
  select j.perfil_id from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.cargo = 'propietario' and j.salida_en is null;
$$;

-- A quien se avisa y cuyo contacto se muestra en scrims y partidos: el propietario.
create or replace function privado.capitan_de(p_equipo_id bigint) returns uuid
language sql stable set search_path = '' as $$
  select privado.propietario_de(p_equipo_id);
$$;

create or replace function privado.mis_partidos() returns setof bigint
language sql stable security definer set search_path = '' as $$
  select p.id
  from public.partidos p
  join public.participantes_etapa pe
    on pe.id in (p.participante_a_id, p.participante_b_id)
  join public.inscripciones i on i.id = pe.inscripcion_id
  where i.equipo_id in (select privado.equipos_que_reporto());
$$;

create or replace function privado.lado_del_capitan(p_partido public.partidos) returns bigint
language plpgsql stable set search_path = '' as $$
declare
  v_lados bigint[];
begin
  select array_agg(pe.id) into v_lados
  from public.participantes_etapa pe
  join public.inscripciones i on i.id = pe.inscripcion_id
  where pe.id in (p_partido.participante_a_id, p_partido.participante_b_id)
    and i.equipo_id in (select privado.equipos_que_reporto());
  if v_lados is null then
    raise exception 'No juegas este partido' using errcode = '42501';
  end if;
  if cardinality(v_lados) > 1 then
    raise exception 'Reportas por los dos equipos; pide a un admin que lo resuelva';
  end if;
  return v_lados[1];
end;
$$;

-- ---------------------------------------------------------------------------
-- Membresías: el cargo viaja con la fila (D3)
-- ---------------------------------------------------------------------------

drop function privado.abrir_membresia(bigint, uuid, text, text, boolean, uuid);

create function privado.abrir_membresia(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text,
  p_es_capitan boolean, p_creado_por uuid, p_cargo text default null
) returns void
language plpgsql set search_path = '' as $$
begin
  if p_tipo in ('titular', 'suplente') and (
    select count(*) from public.jugadores_equipos j
    where j.equipo_id = p_equipo_id and j.tipo = p_tipo and j.salida_en is null
  ) >= 5 then
    raise exception 'El equipo ya tiene 5 jugadores de tipo %', p_tipo;
  end if;

  insert into public.jugadores_equipos
    (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
  values
    (p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, p_es_capitan, p_cargo, p_creado_por);
end;
$$;

create or replace function privado.crear_equipo(
  p_nombre text, p_slug text, p_tipo text, p_rol_juego text
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_equipo_id bigint;
begin
  insert into public.equipos (nombre, slug, creado_por)
  values (btrim(p_nombre), p_slug, v_perfil_id)
  returning id into v_equipo_id;

  perform privado.abrir_membresia(
    v_equipo_id, v_perfil_id, p_tipo, p_rol_juego, true, v_perfil_id, 'propietario');
  return v_equipo_id;
end;
$$;

-- Nadie más que él cambia los datos del propietario.
create function privado.proteger_propietario(
  p_equipo_id bigint, p_perfil_id uuid, p_actor_id uuid, p_mensaje text
) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_perfil_id <> p_actor_id and p_perfil_id = privado.propietario_de(p_equipo_id) then
    raise exception '%', p_mensaje;
  end if;
end;
$$;

create or replace function privado.cambiar_rol_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_anterior public.jugadores_equipos;
begin
  perform privado.proteger_propietario(
    p_equipo_id, p_perfil_id, v_actor_id, 'Solo el propietario cambia su propio rol');
  v_anterior := privado.cerrar_membresia(p_equipo_id, p_perfil_id, v_actor_id);
  perform privado.abrir_membresia(
    p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, v_anterior.es_capitan, v_actor_id,
    v_anterior.cargo);
end;
$$;

-- p_cargo: 'manager' o nulo. La propiedad no se asigna: se pasa.
create function privado.asignar_cargo(
  p_equipo_id bigint, p_perfil_id uuid, p_cargo text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_anterior public.jugadores_equipos;
begin
  if p_cargo = 'propietario' then
    raise exception 'La propiedad se pasa, no se asigna' using errcode = '23514';
  end if;
  if p_perfil_id = privado.propietario_de(p_equipo_id) then
    raise exception 'No se puede cambiar el cargo del propietario';
  end if;
  v_anterior := privado.cerrar_membresia(p_equipo_id, p_perfil_id, v_actor_id);
  perform privado.abrir_membresia(
    p_equipo_id, p_perfil_id, v_anterior.tipo, v_anterior.rol_juego,
    v_anterior.es_capitan, v_actor_id, p_cargo);
end;
$$;

-- La etiqueta de capitán pasa a p_perfil_id; nulo la quita.
create function privado.nombrar_capitan(p_equipo_id bigint, p_perfil_id uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_actual uuid;
  v_fila public.jugadores_equipos;
begin
  select j.perfil_id into v_actual from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.es_capitan and j.salida_en is null;
  if v_actual is not distinct from p_perfil_id then
    return;
  end if;

  if v_actual is not null then
    v_fila := privado.cerrar_membresia(p_equipo_id, v_actual, v_actor_id);
    perform privado.abrir_membresia(
      p_equipo_id, v_actual, v_fila.tipo, v_fila.rol_juego, false, v_actor_id, v_fila.cargo);
  end if;
  if p_perfil_id is not null then
    v_fila := privado.cerrar_membresia(p_equipo_id, p_perfil_id, v_actor_id);
    perform privado.abrir_membresia(
      p_equipo_id, p_perfil_id, v_fila.tipo, v_fila.rol_juego, true, v_actor_id, v_fila.cargo);
  end if;
end;
$$;

create or replace function privado.retirar_jugador(p_equipo_id bigint, p_perfil_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
begin
  if p_perfil_id = privado.propietario_de(p_equipo_id) then
    raise exception 'No se puede sacar al propietario';
  end if;
  perform privado.cerrar_membresia(p_equipo_id, p_perfil_id, v_actor_id);
end;
$$;

create or replace function privado.salir_equipo(p_equipo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_fila public.jugadores_equipos;
begin
  perform privado.bloquear_equipo(p_equipo_id);
  v_fila := privado.cerrar_membresia(p_equipo_id, v_perfil_id, v_perfil_id);
  if v_fila.cargo = 'propietario' then
    raise exception 'Pasa la propiedad antes de salir';
  end if;
end;
$$;

-- El nuevo propietario conserva su rol y deja de ser manager; el anterior se
-- queda en el equipo sin cargo.
create function privado.transferir_propiedad(p_equipo_id bigint, p_perfil_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_propietario_id uuid := privado.bloquear_equipo_como_propietario(p_equipo_id);
  v_actual public.jugadores_equipos;
  v_nuevo public.jugadores_equipos;
begin
  if p_perfil_id = v_propietario_id then
    raise exception 'Ya eres el propietario';
  end if;
  v_actual := privado.cerrar_membresia(p_equipo_id, v_propietario_id, v_propietario_id);
  v_nuevo := privado.cerrar_membresia(p_equipo_id, p_perfil_id, v_propietario_id);
  perform privado.abrir_membresia(
    p_equipo_id, v_propietario_id, v_actual.tipo, v_actual.rol_juego,
    v_actual.es_capitan, v_propietario_id, null);
  perform privado.abrir_membresia(
    p_equipo_id, p_perfil_id, v_nuevo.tipo, v_nuevo.rol_juego,
    v_nuevo.es_capitan, v_propietario_id, 'propietario');
end;
$$;

drop function public.transferir_capitania(bigint, uuid);
drop function privado.transferir_capitania(bigint, uuid);

-- La versión de scrims, solo para el propietario.
create or replace function privado.disolver_equipo(p_equipo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_propietario_id uuid := privado.bloquear_equipo_como_propietario(p_equipo_id);
begin
  if privado.tiene_inscripcion_activa(p_equipo_id, null) then
    raise exception 'El equipo está inscrito en un torneo que no ha terminado';
  end if;

  update public.scrims s
  set estado = 'cancelada', cancelada_en = now(), cancelada_por = v_propietario_id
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
  set salida_en = clock_timestamp(), salida_por = v_propietario_id
  where j.equipo_id = p_equipo_id and j.salida_en is null;

  update public.equipos e set disuelto_en = now() where e.id = p_equipo_id;
end;
$$;

-- La versión de redes_perfiles: el que no puede irse es el propietario.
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
      and j.cargo = 'propietario' and j.salida_en is null;
    if found then
      raise exception 'Pasa la propiedad o disuelve tus equipos antes';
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

  -- Las redes identifican a la persona; no son historial.
  delete from public.redes_perfiles r where r.perfil_id = p_perfil_id;

  perform privado.soltar_cuenta_riot(p_perfil_id, null);

  update privado.roles_plataforma r
  set revocado_en = now()
  where r.perfil_id = p_perfil_id and r.revocado_en is null;

  -- Al final: soltar la cuenta espera a quien esté cerrando la verificación.
  delete from public.notificaciones n where n.perfil_id = p_perfil_id;
end;
$$;

-- El premio, al propietario del equipo al finalizar (antes, a quien inscribió).
create or replace function privado.crear_premios(p_torneo_id bigint) returns void
language plpgsql set search_path = '' as $$
declare
  v_torneo public.torneos;
  v_bolsa bigint;
begin
  select t.* into v_torneo from public.torneos t where t.id = p_torneo_id;
  v_bolsa := case v_torneo.tipo_bolsa
    when 'fija' then v_torneo.bolsa_fija_centavos
    else v_torneo.cuota_centavos * privado.contar_inscritos(p_torneo_id)
      * v_torneo.bolsa_variable_pb / 10000
  end;
  if v_bolsa <= 0 then
    return;
  end if;

  -- No hay empates en un lugar con premio [S23].
  if exists (
    select 1 from public.premios_torneo pr
    join public.inscripciones i
      on i.torneo_id = pr.torneo_id and i.lugar = pr.lugar and i.estado = 'confirmada'
    where pr.torneo_id = p_torneo_id
    group by pr.id having count(*) > 1
  ) then
    raise exception 'Hay un empate en un lugar con premio; desempátalo';
  end if;

  with montos as (
    select pr.id, pr.lugar, v_bolsa * pr.porcentaje_pb / 10000 as monto
    from public.premios_torneo pr where pr.torneo_id = p_torneo_id
  ),
  sobrante as (
    select v_bolsa - sum(m.monto) as centavos, min(m.lugar) as primero from montos m
  )
  insert into public.pagos_premios
    (torneo_id, premio_torneo_id, inscripcion_id, beneficiario_id, monto_centavos, moneda)
  select p_torneo_id, m.id, i.id, privado.propietario_de(i.equipo_id),
    m.monto + case when m.lugar = s.primero then s.centavos else 0 end, v_torneo.moneda
  from montos m
  cross join sobrante s
  join public.inscripciones i
    on i.torneo_id = p_torneo_id and i.estado = 'confirmada' and i.lugar = m.lugar
  where m.monto + case when m.lugar = s.primero then s.centavos else 0 end > 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

create function public.asignar_cargo(
  p_equipo_id bigint, p_perfil_id uuid, p_cargo text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.asignar_cargo(p_equipo_id, p_perfil_id, p_cargo); $$;

create function public.nombrar_capitan(p_equipo_id bigint, p_perfil_id uuid default null)
returns void
language sql security invoker set search_path = ''
as $$ select privado.nombrar_capitan(p_equipo_id, p_perfil_id); $$;

create function public.transferir_propiedad(p_equipo_id bigint, p_perfil_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select privado.transferir_propiedad(p_equipo_id, p_perfil_id); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13). create or replace conserva los permisos anteriores.
-- ---------------------------------------------------------------------------

revoke execute on function
  privado.equipos_que_reporto(),
  privado.bloquear_equipo_como_propietario(bigint),
  privado.propietario_de(bigint),
  privado.abrir_membresia(bigint, uuid, text, text, boolean, uuid, text),
  privado.proteger_propietario(bigint, uuid, uuid, text),
  privado.asignar_cargo(bigint, uuid, text),
  privado.nombrar_capitan(bigint, uuid),
  privado.transferir_propiedad(bigint, uuid),
  public.asignar_cargo(bigint, uuid, text),
  public.nombrar_capitan(bigint, uuid),
  public.transferir_propiedad(bigint, uuid)
from public, anon, authenticated, service_role;

-- equipos_que_reporto se usa en políticas, como equipos_que_capitaneo.
grant execute on function
  privado.equipos_que_reporto(),
  privado.asignar_cargo(bigint, uuid, text),
  privado.nombrar_capitan(bigint, uuid),
  privado.transferir_propiedad(bigint, uuid),
  public.asignar_cargo(bigint, uuid, text),
  public.nombrar_capitan(bigint, uuid),
  public.transferir_propiedad(bigint, uuid)
to authenticated;
