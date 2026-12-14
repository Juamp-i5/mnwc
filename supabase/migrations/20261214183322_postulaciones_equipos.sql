-- Postulaciones a los anuncios de Fichajes (pedido por Juamp, 14 dic 2026).
--
-- - Un jugador se postula a un rol que busca el anuncio de un equipo, con una
--   nota opcional. Una pendiente por jugador y equipo.
-- - El propietario o un manager la acepta (eligiendo tipo y rol de juego: el
--   jugador entra directo, sin contrato) o la rechaza. El jugador puede
--   retirarla mientras está pendiente.
-- - Se cierra sola si el jugador entra al equipo por otra vía, si el equipo
--   retira el anuncio o se disuelve. Al anonimizar, se retira y se borra la nota.
-- - Avisos: a los managers, un aviso por jugador y equipo al día; al jugador,
--   cuando la responden.
--
-- Supuestos (por confirmar con Carlos): aceptar no pasa por una invitación ni
-- lleva contrato; si el anuncio deja de buscar el rol, la postulación sigue;
-- tras un rechazo, el jugador espera 7 días para postularse otra vez a ese equipo.

create table public.postulaciones_equipos (
  id bigint generated always as identity primary key,
  equipo_id bigint not null references public.equipos (id),
  perfil_id uuid not null references public.perfiles (id),
  rol text not null,
  nota text,
  -- cerrada: el jugador entró por otra vía o el equipo retiró el anuncio.
  estado text not null default 'pendiente',
  respondida_en timestamptz,
  respondida_por uuid references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint postulaciones_equipos_rol_ck check (rol in (
    'top', 'jungla', 'mid', 'adc', 'support', 'fill', 'coach', 'staff', 'manager')),
  constraint postulaciones_equipos_estado_ck
    check (estado in ('pendiente', 'aceptada', 'rechazada', 'retirada', 'cerrada')),
  constraint postulaciones_equipos_respondida_ck check (
    (estado in ('aceptada', 'rechazada')) = (respondida_en is not null)
    and (respondida_en is null) = (respondida_por is null)),
  constraint postulaciones_equipos_nota_ck check (
    char_length(nota) between 1 and 500 and nota = btrim(nota))
);
-- Una pendiente por jugador y equipo; las anteriores quedan como historial.
create unique index postulaciones_equipos_pendiente_uk
  on public.postulaciones_equipos (equipo_id, perfil_id) where estado = 'pendiente';
-- Las de un equipo (Editar equipo) y las de un jugador (Mis equipos).
create index postulaciones_equipos_equipo_id_ix on public.postulaciones_equipos (equipo_id, id desc);
create index postulaciones_equipos_perfil_id_ix on public.postulaciones_equipos (perfil_id, id desc);
create index postulaciones_equipos_respondida_por_ix on public.postulaciones_equipos (respondida_por);

create trigger postulaciones_equipos_actualizado_en before update on public.postulaciones_equipos
  for each row execute function privado.fijar_actualizado_en();

alter table public.notificaciones
  add column postulacion_equipo_id bigint references public.postulaciones_equipos (id),
  drop constraint notificaciones_tipo_ck,
  drop constraint notificaciones_datos_ck,
  add constraint notificaciones_tipo_ck check (tipo in (
    'riot_vinculada', 'riot_fallida', 'invitacion_equipo', 'inscripcion_torneo',
    'scrim_tomada', 'scrim_confirmada', 'scrim_rechazada', 'scrim_cancelada',
    'partido_listo', 'resultado_reportado', 'partido_en_revision', 'partido_resuelto',
    'premio_pagado', 'partido_apelado', 'partido_apelacion_resuelta',
    'duo_postulacion', 'duo_aceptada', 'duo_rechazada',
    'ticket_nuevo', 'ticket_respondido', 'ticket_cerrado',
    'fichaje_postulacion', 'fichaje_aceptada', 'fichaje_rechazada')),
  add constraint notificaciones_datos_ck check (
    (tipo = 'invitacion_equipo') = (invitacion_id is not null)
    and (tipo in ('riot_vinculada', 'riot_fallida')) = (riot_id is not null)
    and (tipo = 'inscripcion_torneo') = (inscripcion_jugador_id is not null)
    and (tipo like 'scrim\_%') = (scrim_id is not null)
    and (tipo like 'partido\_%' or tipo = 'resultado_reportado') = (partido_id is not null)
    and (tipo = 'premio_pagado') = (pago_premio_id is not null)
    and (tipo like 'duo\_%') = (postulacion_duo_id is not null)
    and (tipo like 'ticket\_%') = (ticket_id is not null)
    and (tipo like 'fichaje\_%') = (postulacion_equipo_id is not null)
  );
create index notificaciones_postulacion_equipo_id_ix
  on public.notificaciones (postulacion_equipo_id);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

create function privado.postularme_equipo(
  p_equipo_id bigint, p_rol text, p_nota text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_anuncio public.anuncios_equipos;
  v_postulacion_id bigint;
  v_manager_id uuid;
begin
  -- Bloquea el equipo, como aceptar una invitación: así no se cruza con que el
  -- jugador entre por otra vía (el trigger que cierra no vería esta fila).
  perform 1 from public.equipos e where e.id = p_equipo_id and e.disuelto_en is null for update;
  if not found then
    raise exception 'El equipo no tiene un anuncio publicado';
  end if;
  select a.* into v_anuncio from public.anuncios_equipos a where a.equipo_id = p_equipo_id;
  if not found then
    raise exception 'El equipo no tiene un anuncio publicado';
  end if;
  if not p_rol = any (v_anuncio.roles) then
    raise exception 'El equipo no busca ese rol';
  end if;

  perform 1 from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.perfil_id = v_perfil_id and j.salida_en is null;
  if found then
    raise exception 'Ya estás en este equipo';
  end if;

  perform 1 from public.postulaciones_equipos p
  where p.equipo_id = p_equipo_id and p.perfil_id = v_perfil_id and p.estado = 'rechazada'
    and p.respondida_en > now() - interval '7 days';
  if found then
    raise exception 'Este equipo rechazó tu postulación hace poco. Podrás postularte otra vez en unos días';
  end if;

  begin
    insert into public.postulaciones_equipos (equipo_id, perfil_id, rol, nota)
    values (p_equipo_id, v_perfil_id, p_rol, nullif(btrim(p_nota), ''))
    returning id into v_postulacion_id;
  exception when unique_violation then
    raise exception 'Ya tienes una postulación pendiente con este equipo';
  end;

  -- Retirarse y volver el mismo día (en la zona del sitio) no avisa otra vez:
  -- así no se llena de avisos a los managers. Tras un cierre sí se avisa.
  perform 1 from public.notificaciones n
  join public.postulaciones_equipos p on p.id = n.postulacion_equipo_id
  where p.equipo_id = p_equipo_id and p.perfil_id = v_perfil_id
    and p.estado = 'retirada' and n.tipo = 'fichaje_postulacion'
    and (n.creado_en at time zone 'America/Mexico_City')::date
      = (now() at time zone 'America/Mexico_City')::date;
  if not found then
    for v_manager_id in
      select j.perfil_id from public.jugadores_equipos j
      join public.perfiles pe on pe.id = j.perfil_id
      where j.equipo_id = p_equipo_id and j.cargo is not null and j.salida_en is null
        and pe.anonimizado_en is null
    loop
      insert into public.notificaciones (perfil_id, tipo, postulacion_equipo_id)
      values (v_manager_id, 'fichaje_postulacion', v_postulacion_id);
    end loop;
  end if;
  return v_postulacion_id;
end;
$$;

create function privado.retirar_postulacion_equipo(p_postulacion_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  update public.postulaciones_equipos p set estado = 'retirada'
  where p.id = p_postulacion_id and p.perfil_id = v_perfil_id and p.estado = 'pendiente';
  if not found then
    raise exception 'No tienes esa postulación pendiente';
  end if;
end;
$$;

-- Aceptar pide el lugar en el equipo; abrir_membresia cuida el cupo de 5.
create function privado.responder_postulacion_equipo(
  p_postulacion_id bigint, p_aceptar boolean, p_tipo text default null,
  p_rol_juego text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_postulacion public.postulaciones_equipos;
  v_actor_id uuid;
begin
  if p_aceptar is null then
    raise exception 'Indica si aceptas la postulación';
  end if;

  select p.* into v_postulacion from public.postulaciones_equipos p
  where p.id = p_postulacion_id;
  if not found then
    -- El mismo error que una ajena: no revela qué postulaciones existen.
    raise exception 'Solo el propietario o un manager pueden hacer esto' using errcode = '42501';
  end if;
  -- Siempre equipo antes que postulación; el UPDATE relee el estado ya bloqueado.
  v_actor_id := privado.bloquear_equipo_como_capitan(v_postulacion.equipo_id);

  if p_aceptar and p_tipo is null then
    raise exception 'Elige el lugar del jugador en el equipo';
  end if;

  update public.postulaciones_equipos p
  set estado = case when p_aceptar then 'aceptada' else 'rechazada' end,
      respondida_en = now(), respondida_por = v_actor_id
  where p.id = p_postulacion_id and p.estado = 'pendiente';
  if not found then
    raise exception 'La postulación ya no está pendiente';
  end if;

  -- Espera a una anonimización en curso, para no meter un perfil borrado.
  perform privado.exigir_perfil_activo(v_postulacion.perfil_id);
  if p_aceptar then
    -- Si ya lo habían invitado por nombre, esa invitación sobra.
    update public.invitaciones_equipos i
    set estado = 'cancelada', respondida_en = now()
    where i.equipo_id = v_postulacion.equipo_id and i.perfil_id = v_postulacion.perfil_id
      and i.estado = 'pendiente';
    perform privado.abrir_membresia(
      v_postulacion.equipo_id, v_postulacion.perfil_id, p_tipo, p_rol_juego, false, v_actor_id);
  end if;

  insert into public.notificaciones (perfil_id, tipo, postulacion_equipo_id)
  values (v_postulacion.perfil_id,
    case when p_aceptar then 'fichaje_aceptada' else 'fichaje_rechazada' end, p_postulacion_id);
end;
$$;

-- Resuelta de cualquier forma, los avisos a los managers ya no piden nada.
create function privado.resolver_avisos_postulacion() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.notificaciones n set leida_en = now()
  where n.postulacion_equipo_id = new.id and n.tipo = 'fichaje_postulacion'
    and n.leida_en is null;
  return null;
end;
$$;

create trigger postulaciones_equipos_resolver
  after update of estado on public.postulaciones_equipos
  for each row when (old.estado = 'pendiente' and new.estado <> 'pendiente')
  execute function privado.resolver_avisos_postulacion();

-- Entrar al equipo por otra vía (invitación, enlace) la cierra.
create function privado.cerrar_postulaciones_al_entrar() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.postulaciones_equipos p set estado = 'cerrada'
  where p.equipo_id = new.equipo_id and p.perfil_id = new.perfil_id and p.estado = 'pendiente';
  return null;
end;
$$;

create trigger jugadores_equipos_cerrar_postulaciones
  after insert on public.jugadores_equipos
  for each row execute function privado.cerrar_postulaciones_al_entrar();

-- Retirar el anuncio o disolver el equipo cierra las pendientes.
create function privado.cerrar_postulaciones_equipo() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.postulaciones_equipos p set estado = 'cerrada'
  where p.equipo_id = old.equipo_id and p.estado = 'pendiente';
  return null;
end;
$$;

create trigger anuncios_equipos_cerrar_postulaciones
  after delete on public.anuncios_equipos
  for each row execute function privado.cerrar_postulaciones_equipo();

create function privado.cerrar_postulaciones_disuelto() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.postulaciones_equipos p set estado = 'cerrada'
  where p.equipo_id = new.id and p.estado = 'pendiente';
  return null;
end;
$$;

create trigger equipos_cerrar_postulaciones
  after update of disuelto_en on public.equipos
  for each row when (old.disuelto_en is null and new.disuelto_en is not null)
  execute function privado.cerrar_postulaciones_disuelto();

-- Anonimizar retira las pendientes y borra las notas, que identifican a la persona.
create function privado.limpiar_postulaciones_anonimizado() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.postulaciones_equipos p set
    nota = null,
    estado = case when p.estado = 'pendiente' then 'retirada' else p.estado end
  where p.perfil_id = new.id and (p.nota is not null or p.estado = 'pendiente');
  return null;
end;
$$;

create trigger perfiles_limpiar_postulaciones after update of anonimizado_en on public.perfiles
  for each row when (new.anonimizado_en is not null and old.anonimizado_en is null)
  execute function privado.limpiar_postulaciones_anonimizado();

create function public.postularme_equipo(p_equipo_id bigint, p_rol text, p_nota text default null)
returns bigint
language sql security invoker set search_path = ''
as $$ select privado.postularme_equipo(p_equipo_id, p_rol, p_nota); $$;

create function public.retirar_postulacion_equipo(p_postulacion_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.retirar_postulacion_equipo(p_postulacion_id); $$;

create function public.responder_postulacion_equipo(
  p_postulacion_id bigint, p_aceptar boolean, p_tipo text default null,
  p_rol_juego text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.responder_postulacion_equipo(p_postulacion_id, p_aceptar, p_tipo, p_rol_juego); $$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.postulaciones_equipos enable row level security;
-- La ven quien se postuló y quienes administran el equipo.
create policy postulaciones_equipos_leer on public.postulaciones_equipos
  for select to authenticated using (
    perfil_id = (select auth.uid())
    or equipo_id in (select privado.equipos_que_capitaneo()));
revoke all on public.postulaciones_equipos from public, anon, authenticated, service_role;
grant select on public.postulaciones_equipos to authenticated, service_role;

revoke execute on function
  privado.postularme_equipo(bigint, text, text),
  privado.retirar_postulacion_equipo(bigint),
  privado.responder_postulacion_equipo(bigint, boolean, text, text),
  privado.resolver_avisos_postulacion(),
  privado.cerrar_postulaciones_al_entrar(),
  privado.cerrar_postulaciones_equipo(),
  privado.cerrar_postulaciones_disuelto(),
  privado.limpiar_postulaciones_anonimizado(),
  public.postularme_equipo(bigint, text, text),
  public.retirar_postulacion_equipo(bigint),
  public.responder_postulacion_equipo(bigint, boolean, text, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.postularme_equipo(bigint, text, text),
  privado.retirar_postulacion_equipo(bigint),
  privado.responder_postulacion_equipo(bigint, boolean, text, text),
  public.postularme_equipo(bigint, text, text),
  public.retirar_postulacion_equipo(bigint),
  public.responder_postulacion_equipo(bigint, boolean, text, text)
to authenticated;
