-- Apelaciones de partidos (roadmap de Carlos, 30 nov 2026).
--
-- - Apela el propietario, un manager o el capitán de uno de los dos equipos,
--   mientras el torneo está en curso: por el resultado o por otro problema.
-- - Una apelación abierta a la vez por equipo y partido.
-- - La resuelve un admin, aceptándola o rechazándola, siempre con respuesta.
--   Si aceptarla cambia el resultado, lo corrige con corregir_partido: así
--   toda corrección pasa por el mismo lugar auditado.
-- - La ven los dos equipos del partido y los admins.
-- - Avisos: a los admins al abrirse; a quien apeló al resolverse.

create table public.apelaciones (
  id bigint generated always as identity primary key,
  partido_id bigint not null references public.partidos (id),
  participante_id bigint not null references public.participantes_etapa (id),
  tipo text not null,
  descripcion text not null,
  estado text not null default 'abierta',
  respuesta text,
  resuelta_por uuid references public.perfiles (id),
  resuelta_en timestamptz,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  constraint apelaciones_tipo_ck check (tipo in ('resultado', 'otro')),
  constraint apelaciones_descripcion_ck check (
    char_length(descripcion) between 10 and 2000 and descripcion = btrim(descripcion)),
  constraint apelaciones_estado_ck check (estado in ('abierta', 'aceptada', 'rechazada')),
  constraint apelaciones_respuesta_ck check (
    char_length(respuesta) between 1 and 2000 and respuesta = btrim(respuesta)),
  constraint apelaciones_resuelta_ck check (
    (estado = 'abierta') = (respuesta is null)
    and (estado = 'abierta') = (resuelta_por is null)
    and (estado = 'abierta') = (resuelta_en is null))
);
create unique index apelaciones_abierta_uk
  on public.apelaciones (partido_id, participante_id) where estado = 'abierta';
create index apelaciones_partido_ix on public.apelaciones (partido_id);
create index apelaciones_participante_ix on public.apelaciones (participante_id);
create index apelaciones_abiertas_ix on public.apelaciones (creado_en) where estado = 'abierta';
create index apelaciones_resuelta_por_ix on public.apelaciones (resuelta_por);
create index apelaciones_creado_por_ix on public.apelaciones (creado_por);

alter table public.notificaciones
  drop constraint notificaciones_tipo_ck,
  add constraint notificaciones_tipo_ck check (tipo in (
    'riot_vinculada', 'riot_fallida', 'invitacion_equipo', 'inscripcion_torneo',
    'scrim_tomada', 'scrim_confirmada', 'scrim_rechazada', 'scrim_cancelada',
    'partido_listo', 'resultado_reportado', 'partido_en_revision', 'partido_resuelto',
    'premio_pagado', 'partido_apelado', 'partido_apelacion_resuelta'));

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

create function privado.apelar_partido(p_partido_id bigint, p_tipo text, p_descripcion text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_partido public.partidos := privado.bloquear_partido(p_partido_id);
  v_lado bigint := privado.lado_del_capitan(v_partido);
  v_id bigint;
begin
  if v_partido.estado = 'bye' then
    raise exception 'Un pase directo no se apela';
  end if;

  insert into public.apelaciones (partido_id, participante_id, tipo, descripcion, creado_por)
  values (p_partido_id, v_lado, p_tipo, btrim(p_descripcion), v_perfil_id)
  returning id into v_id;

  insert into public.notificaciones (perfil_id, tipo, partido_id)
  select r.perfil_id, 'partido_apelado', p_partido_id
  from privado.roles_plataforma r
  join public.perfiles pf on pf.id = r.perfil_id
  where r.rol = 'admin' and r.revocado_en is null and pf.anonimizado_en is null;
  return v_id;
end;
$$;

create function privado.resolver_apelacion(
  p_apelacion_id bigint, p_aceptar boolean, p_respuesta text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.apelaciones;
  v_despues public.apelaciones;
begin
  if p_aceptar is null then
    raise exception 'Falta la respuesta';
  end if;
  if coalesce(btrim(p_respuesta), '') = '' then
    raise exception 'Escribe la respuesta';
  end if;
  select a.* into v_antes from public.apelaciones a where a.id = p_apelacion_id for update;
  if not found then
    raise exception 'La apelación no existe';
  end if;
  if v_antes.estado <> 'abierta' then
    raise exception 'La apelación ya está resuelta';
  end if;

  update public.apelaciones a set
    estado = case when p_aceptar then 'aceptada' else 'rechazada' end,
    respuesta = btrim(p_respuesta), resuelta_por = v_admin_id, resuelta_en = now()
  where a.id = p_apelacion_id
  returning a.* into v_despues;

  update public.notificaciones n set leida_en = now()
  where n.partido_id = v_antes.partido_id and n.tipo = 'partido_apelado' and n.leida_en is null
    and not exists (
      select 1 from public.apelaciones o
      where o.partido_id = v_antes.partido_id and o.estado = 'abierta');

  insert into public.notificaciones (perfil_id, tipo, partido_id)
  select pf.id, 'partido_apelacion_resuelta', v_antes.partido_id
  from public.perfiles pf where pf.id = v_antes.creado_por and pf.anonimizado_en is null;

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, despues, motivo)
  values (v_admin_id, 'resolver_apelacion', 'apelaciones', p_apelacion_id::text,
    to_jsonb(v_antes), to_jsonb(v_despues), btrim(p_respuesta));
end;
$$;

create function public.apelar_partido(p_partido_id bigint, p_tipo text, p_descripcion text)
returns bigint
language sql security invoker set search_path = ''
as $$ select privado.apelar_partido(p_partido_id, p_tipo, p_descripcion); $$;

create function public.resolver_apelacion(
  p_apelacion_id bigint, p_aceptar boolean, p_respuesta text
) returns void
language sql security invoker set search_path = ''
as $$ select privado.resolver_apelacion(p_apelacion_id, p_aceptar, p_respuesta); $$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.apelaciones enable row level security;
-- Los dos equipos del partido y los admins. Sin acceso anónimo.
create policy apelaciones_leer on public.apelaciones
  for select to authenticated
  using (
    partido_id in (select privado.mis_partidos())
    or (select privado.es_admin())
  );
revoke all on public.apelaciones from public, anon, authenticated, service_role;
grant select on public.apelaciones to authenticated, service_role;

revoke execute on function
  privado.apelar_partido(bigint, text, text),
  privado.resolver_apelacion(bigint, boolean, text),
  public.apelar_partido(bigint, text, text),
  public.resolver_apelacion(bigint, boolean, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.apelar_partido(bigint, text, text),
  privado.resolver_apelacion(bigint, boolean, text),
  public.apelar_partido(bigint, text, text),
  public.resolver_apelacion(bigint, boolean, text)
to authenticated;
