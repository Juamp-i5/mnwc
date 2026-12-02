-- Soporte por tickets (roadmap de Carlos, 30 nov 2026; decidido 1 dic 2026).
--
-- - Cualquier jugador abre un ticket: reseña, sugerencia o reporte, con un
--   asunto y su primer mensaje. En un reporte puede indicar, si quiere, a qué
--   jugador o equipo reporta.
-- - El ticket es una conversación entre quien lo abrió y los admins. Solo
--   ellos lo ven.
-- - Estado: abierto (espera a un admin), respondido (espera al jugador) y
--   cerrado. Solo un admin lo cierra; cerrado ya no recibe mensajes.
-- - Avisos: a los admins cuando llega un ticket; al jugador cuando un admin
--   responde o lo cierra.
-- - Supuesto: sin archivos adjuntos. Los mensajes no se editan ni se borran.

create table public.tickets_soporte (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.perfiles (id),
  tipo text not null,
  asunto text not null,
  estado text not null default 'abierto',
  jugador_reportado_id uuid references public.perfiles (id),
  equipo_reportado_id bigint references public.equipos (id),
  cerrado_por uuid references public.perfiles (id),
  cerrado_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint tickets_soporte_tipo_ck check (tipo in ('resena', 'sugerencia', 'reporte')),
  constraint tickets_soporte_estado_ck check (estado in ('abierto', 'respondido', 'cerrado')),
  constraint tickets_soporte_asunto_ck check (
    char_length(asunto) between 3 and 120 and asunto = btrim(asunto)),
  -- Solo un reporte señala a alguien.
  constraint tickets_soporte_reportado_ck check (
    tipo = 'reporte' or (jugador_reportado_id is null and equipo_reportado_id is null)),
  constraint tickets_soporte_cerrado_ck check (
    (estado = 'cerrado') = (cerrado_en is not null and cerrado_por is not null))
);
-- Mis tickets y, para los admins, la lista por estado.
create index tickets_soporte_perfil_id_ix on public.tickets_soporte (perfil_id, id desc);
create index tickets_soporte_estado_ix on public.tickets_soporte (estado, actualizado_en desc);
create index tickets_soporte_jugador_reportado_id_ix on public.tickets_soporte (jugador_reportado_id);
create index tickets_soporte_equipo_reportado_id_ix on public.tickets_soporte (equipo_reportado_id);
create index tickets_soporte_cerrado_por_ix on public.tickets_soporte (cerrado_por);

create trigger tickets_soporte_actualizado_en before update on public.tickets_soporte
  for each row execute function privado.fijar_actualizado_en();

create table public.mensajes_ticket (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.tickets_soporte (id),
  autor_id uuid not null references public.perfiles (id),
  -- Si lo escribió como admin: se guarda porque el rol puede cambiar después.
  de_admin boolean not null,
  texto text not null,
  creado_en timestamptz not null default now(),
  constraint mensajes_ticket_texto_ck check (
    char_length(texto) between 1 and 2000 and texto = btrim(texto))
);
create index mensajes_ticket_ticket_id_ix on public.mensajes_ticket (ticket_id, id);
create index mensajes_ticket_autor_id_ix on public.mensajes_ticket (autor_id);

-- Los mensajes son historial.
create trigger mensajes_ticket_sin_cambios before update or delete on public.mensajes_ticket
  for each row execute function privado.impedir_cambios();

alter table public.notificaciones
  add column ticket_id bigint references public.tickets_soporte (id),
  drop constraint notificaciones_tipo_ck,
  drop constraint notificaciones_datos_ck,
  add constraint notificaciones_tipo_ck check (tipo in (
    'riot_vinculada', 'riot_fallida', 'invitacion_equipo', 'inscripcion_torneo',
    'scrim_tomada', 'scrim_confirmada', 'scrim_rechazada', 'scrim_cancelada',
    'partido_listo', 'resultado_reportado', 'partido_en_revision', 'partido_resuelto',
    'premio_pagado', 'partido_apelado', 'partido_apelacion_resuelta',
    'duo_postulacion', 'duo_aceptada', 'duo_rechazada',
    'ticket_nuevo', 'ticket_respondido', 'ticket_cerrado')),
  add constraint notificaciones_datos_ck check (
    (tipo = 'invitacion_equipo') = (invitacion_id is not null)
    and (tipo in ('riot_vinculada', 'riot_fallida')) = (riot_id is not null)
    and (tipo = 'inscripcion_torneo') = (inscripcion_jugador_id is not null)
    and (tipo like 'scrim\_%') = (scrim_id is not null)
    and (tipo like 'partido\_%' or tipo = 'resultado_reportado') = (partido_id is not null)
    and (tipo = 'premio_pagado') = (pago_premio_id is not null)
    and (tipo like 'duo\_%') = (postulacion_duo_id is not null)
    and (tipo like 'ticket\_%') = (ticket_id is not null)
  );
create index notificaciones_ticket_id_ix on public.notificaciones (ticket_id);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Admins activos, para avisarles.
create function privado.admins() returns setof uuid
language sql stable set search_path = '' as $$
  select distinct r.perfil_id
  from privado.roles_plataforma r
  join public.perfiles p on p.id = r.perfil_id
  where r.rol = 'admin' and r.revocado_en is null and p.anonimizado_en is null;
$$;

create function privado.abrir_ticket(
  p_tipo text, p_asunto text, p_texto text,
  p_jugador_reportado text default null, p_equipo_reportado text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
  v_jugador_id uuid;
  v_equipo_id bigint;
  v_ticket_id bigint;
begin
  if nullif(btrim(p_jugador_reportado), '') is not null then
    select p.id into v_jugador_id from public.perfiles p
    where lower(p.nombre_usuario) = lower(btrim(p_jugador_reportado))
      and p.anonimizado_en is null;
    if v_jugador_id is null then
      raise exception 'No existe un jugador con ese nombre de usuario';
    end if;
  end if;
  if nullif(btrim(p_equipo_reportado), '') is not null then
    select e.id into v_equipo_id from public.equipos e
    where lower(e.nombre) = lower(btrim(p_equipo_reportado));
    if v_equipo_id is null then
      raise exception 'No existe un equipo con ese nombre';
    end if;
  end if;

  insert into public.tickets_soporte
    (perfil_id, tipo, asunto, jugador_reportado_id, equipo_reportado_id)
  values (v_perfil_id, p_tipo, btrim(p_asunto), v_jugador_id, v_equipo_id)
  returning id into v_ticket_id;
  insert into public.mensajes_ticket (ticket_id, autor_id, de_admin, texto)
  values (v_ticket_id, v_perfil_id, false, btrim(p_texto));

  insert into public.notificaciones (perfil_id, tipo, ticket_id)
  select a, 'ticket_nuevo', v_ticket_id from privado.admins() a where a <> v_perfil_id;
  return v_ticket_id;
end;
$$;

-- Bloquea el ticket y revisa que quien llama lo pueda atender: su dueño o un
-- admin. Devuelve si es admin (y no el dueño).
create function privado.bloquear_ticket(p_ticket_id bigint)
returns table (perfil_id uuid, dueno_id uuid, como_admin boolean)
language plpgsql set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_ticket public.tickets_soporte;
begin
  select * into v_ticket from public.tickets_soporte t where t.id = p_ticket_id for update;
  if v_ticket.id is null then
    raise exception 'El ticket no existe';
  end if;
  if v_ticket.perfil_id <> v_perfil_id and not privado.es_admin() then
    raise exception 'El ticket no existe';
  end if;
  if v_ticket.estado = 'cerrado' then
    raise exception 'El ticket está cerrado';
  end if;
  return query select v_perfil_id, v_ticket.perfil_id,
    v_ticket.perfil_id <> v_perfil_id;
end;
$$;

create function privado.responder_ticket(p_ticket_id bigint, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  select * into v from privado.bloquear_ticket(p_ticket_id);
  insert into public.mensajes_ticket (ticket_id, autor_id, de_admin, texto)
  values (p_ticket_id, v.perfil_id, v.como_admin, btrim(p_texto));
  update public.tickets_soporte t
  set estado = case when v.como_admin then 'respondido' else 'abierto' end
  where t.id = p_ticket_id;
  if v.como_admin then
    insert into public.notificaciones (perfil_id, tipo, ticket_id)
    values (v.dueno_id, 'ticket_respondido', p_ticket_id);
  end if;
end;
$$;

create function privado.cerrar_ticket(p_ticket_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  if not privado.es_admin() then
    raise exception 'Solo un admin cierra tickets' using errcode = '42501';
  end if;
  select * into v from privado.bloquear_ticket(p_ticket_id);
  update public.tickets_soporte t
  set estado = 'cerrado', cerrado_en = now(), cerrado_por = v.perfil_id
  where t.id = p_ticket_id;
  if v.dueno_id <> v.perfil_id then
    insert into public.notificaciones (perfil_id, tipo, ticket_id)
    values (v.dueno_id, 'ticket_cerrado', p_ticket_id);
  end if;
end;
$$;

create function public.abrir_ticket(
  p_tipo text, p_asunto text, p_texto text,
  p_jugador_reportado text default null, p_equipo_reportado text default null
) returns bigint
language sql security invoker set search_path = ''
as $$
  select privado.abrir_ticket(p_tipo, p_asunto, p_texto, p_jugador_reportado, p_equipo_reportado);
$$;

create function public.responder_ticket(p_ticket_id bigint, p_texto text) returns void
language sql security invoker set search_path = ''
as $$ select privado.responder_ticket(p_ticket_id, p_texto); $$;

create function public.cerrar_ticket(p_ticket_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.cerrar_ticket(p_ticket_id); $$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.tickets_soporte enable row level security;
alter table public.mensajes_ticket enable row level security;

create policy tickets_soporte_leer on public.tickets_soporte
  for select to authenticated
  using (perfil_id = (select auth.uid()) or (select privado.es_admin()));
-- La subconsulta aplica la RLS de tickets_soporte.
create policy mensajes_ticket_leer on public.mensajes_ticket
  for select to authenticated
  using (exists (select 1 from public.tickets_soporte t where t.id = ticket_id));

revoke all on public.tickets_soporte, public.mensajes_ticket
  from public, anon, authenticated, service_role;
grant select on public.tickets_soporte, public.mensajes_ticket to authenticated, service_role;

revoke execute on function
  privado.admins(),
  privado.abrir_ticket(text, text, text, text, text),
  privado.bloquear_ticket(bigint),
  privado.responder_ticket(bigint, text),
  privado.cerrar_ticket(bigint),
  public.abrir_ticket(text, text, text, text, text),
  public.responder_ticket(bigint, text),
  public.cerrar_ticket(bigint)
from public, anon, authenticated, service_role;

grant execute on function
  privado.abrir_ticket(text, text, text, text, text),
  privado.responder_ticket(bigint, text),
  privado.cerrar_ticket(bigint),
  public.abrir_ticket(text, text, text, text, text),
  public.responder_ticket(bigint, text),
  public.cerrar_ticket(bigint)
to authenticated;
