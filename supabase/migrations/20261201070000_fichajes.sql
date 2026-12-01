-- Fichajes (roadmap de Carlos, 30 nov 2026).
--
-- - Equipos que buscan jugadores: un anuncio por equipo, que publica o retira
--   el propietario o un manager. Roles buscados (de juego o coach, staff,
--   manager), servidores, rango de SoloQ, idiomas y descripción.
-- - Jugadores que buscan equipo: una ficha por jugador, con roles en orden de
--   prioridad, servidores, disponibilidad y una nota. El rango, las cuentas y
--   los idiomas salen de su perfil.
-- - Para fichar a un jugador, el equipo lo invita como siempre, ahora con una
--   nota opcional; él acepta o rechaza la invitación.
-- - Anuncios y fichas son públicos. Al eliminar la cuenta, la ficha se borra.

alter table public.invitaciones_equipos
  add column nota text,
  add constraint invitaciones_equipos_nota_ck
    check (char_length(nota) between 1 and 500 and nota = btrim(nota));

create table public.anuncios_equipos (
  id bigint generated always as identity primary key,
  equipo_id bigint not null references public.equipos (id),
  roles text[] not null,
  -- Validados contra la tabla servidores en publicar_anuncio_equipo.
  servidores text[] not null,
  rango_min_id smallint references public.rangos (id),
  rango_max_id smallint references public.rangos (id),
  idiomas text[] not null default '{}',
  descripcion text not null,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint anuncios_equipos_equipo_uk unique (equipo_id),
  constraint anuncios_equipos_roles_ck check (
    cardinality(roles) between 1 and 9
    and roles <@ array['top', 'jungla', 'mid', 'adc', 'support', 'fill', 'coach', 'staff', 'manager']),
  constraint anuncios_equipos_servidores_ck check (cardinality(servidores) >= 1),
  constraint anuncios_equipos_rangos_ck check (rango_min_id <= rango_max_id),
  constraint anuncios_equipos_idiomas_ck check (idiomas <@ array[
    'es', 'en', 'pt', 'fr', 'de', 'it', 'ru', 'tr', 'ar', 'ko', 'ja', 'zh', 'vi', 'pl', 'tl']),
  constraint anuncios_equipos_descripcion_ck check (
    char_length(descripcion) between 1 and 2000 and descripcion = btrim(descripcion))
);
create index anuncios_equipos_rango_min_ix on public.anuncios_equipos (rango_min_id);
create index anuncios_equipos_rango_max_ix on public.anuncios_equipos (rango_max_id);
create index anuncios_equipos_creado_por_ix on public.anuncios_equipos (creado_por);

create table public.fichas_jugadores (
  perfil_id uuid primary key references public.perfiles (id),
  -- En orden de prioridad.
  roles text[] not null,
  servidores text[] not null,
  disponibilidad text[] not null default '{}',
  nota text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint fichas_jugadores_roles_ck check (
    cardinality(roles) between 1 and 9
    and roles <@ array['top', 'jungla', 'mid', 'adc', 'support', 'fill', 'coach', 'staff', 'manager']),
  constraint fichas_jugadores_servidores_ck check (cardinality(servidores) >= 1),
  constraint fichas_jugadores_disponibilidad_ck check (disponibilidad <@ array[
    'temprano', 'tarde', 'noche', 'entre_semana', 'fin_de_semana']),
  constraint fichas_jugadores_nota_ck check (
    char_length(nota) between 1 and 500 and nota = btrim(nota))
);

create trigger anuncios_equipos_actualizado_en before update on public.anuncios_equipos
  for each row execute function privado.fijar_actualizado_en();
create trigger fichas_jugadores_actualizado_en before update on public.fichas_jugadores
  for each row execute function privado.fijar_actualizado_en();

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

create function privado.exigir_servidores(p_servidores text[]) returns void
language plpgsql stable set search_path = '' as $$
begin
  if exists (
    select 1 from unnest(p_servidores) x
    where x not in (select s.codigo from public.servidores s)
  ) then
    raise exception 'Elige servidores de la lista';
  end if;
end;
$$;

-- Publica o reemplaza el anuncio del equipo.
create function privado.publicar_anuncio_equipo(
  p_equipo_id bigint, p_roles text[], p_servidores text[], p_descripcion text,
  p_idiomas text[] default '{}', p_rango_min_id smallint default null,
  p_rango_max_id smallint default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
begin
  perform privado.exigir_servidores(p_servidores);
  insert into public.anuncios_equipos as a (
    equipo_id, roles, servidores, rango_min_id, rango_max_id, idiomas, descripcion, creado_por
  ) values (
    p_equipo_id, p_roles, p_servidores, p_rango_min_id, p_rango_max_id,
    coalesce(p_idiomas, '{}'), btrim(p_descripcion), v_perfil_id
  )
  on conflict (equipo_id) do update set
    roles = excluded.roles, servidores = excluded.servidores,
    rango_min_id = excluded.rango_min_id, rango_max_id = excluded.rango_max_id,
    idiomas = excluded.idiomas, descripcion = excluded.descripcion;
end;
$$;

create function privado.retirar_anuncio_equipo(p_equipo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);
  delete from public.anuncios_equipos a where a.equipo_id = p_equipo_id;
end;
$$;

-- Publica o reemplaza la ficha propia.
create function privado.publicar_ficha(
  p_roles text[], p_servidores text[], p_disponibilidad text[], p_nota text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
begin
  if cardinality(p_roles) <> (select count(distinct x) from unnest(p_roles) x) then
    raise exception 'No repitas roles';
  end if;
  perform privado.exigir_servidores(p_servidores);
  insert into public.fichas_jugadores as f (perfil_id, roles, servidores, disponibilidad, nota)
  values (v_perfil_id, p_roles, p_servidores, coalesce(p_disponibilidad, '{}'),
    nullif(btrim(p_nota), ''))
  on conflict (perfil_id) do update set
    roles = excluded.roles, servidores = excluded.servidores,
    disponibilidad = excluded.disponibilidad, nota = excluded.nota;
end;
$$;

create function privado.retirar_ficha() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
begin
  delete from public.fichas_jugadores f where f.perfil_id = v_perfil_id;
end;
$$;

-- La de fase 1, más la nota.
drop function public.invitar_jugador(bigint, uuid, text, text);
drop function privado.invitar_jugador(bigint, uuid, text, text);

create function privado.invitar_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text default null,
  p_nota text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_invitacion_id bigint;
begin
  perform 1 from public.perfiles p
  where p.id = p_perfil_id and p.anonimizado_en is null;
  if not found then
    raise exception 'El jugador no existe';
  end if;

  perform 1 from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.perfil_id = p_perfil_id and j.salida_en is null;
  if found then
    raise exception 'El jugador ya está en el equipo';
  end if;

  insert into public.invitaciones_equipos
    (equipo_id, perfil_id, tipo, rol_juego, nota, creado_por)
  values (p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, nullif(btrim(p_nota), ''), v_capitan_id)
  returning id into v_invitacion_id;
  return v_invitacion_id;
end;
$$;

create function public.invitar_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text default null,
  p_nota text default null
) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.invitar_jugador(p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, p_nota); $$;

create function public.publicar_anuncio_equipo(
  p_equipo_id bigint, p_roles text[], p_servidores text[], p_descripcion text,
  p_idiomas text[] default '{}', p_rango_min_id smallint default null,
  p_rango_max_id smallint default null
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.publicar_anuncio_equipo(
    p_equipo_id, p_roles, p_servidores, p_descripcion, p_idiomas, p_rango_min_id, p_rango_max_id);
$$;

create function public.retirar_anuncio_equipo(p_equipo_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.retirar_anuncio_equipo(p_equipo_id); $$;

create function public.publicar_ficha(
  p_roles text[], p_servidores text[], p_disponibilidad text[], p_nota text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.publicar_ficha(p_roles, p_servidores, p_disponibilidad, p_nota); $$;

create function public.retirar_ficha() returns void
language sql security invoker set search_path = ''
as $$ select privado.retirar_ficha(); $$;

-- Al anonimizar un perfil, su ficha se borra: identifica a la persona.
create function privado.borrar_ficha_anonimizada() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.fichas_jugadores f where f.perfil_id = new.id;
  return new;
end;
$$;

create trigger perfiles_borrar_ficha after update of anonimizado_en on public.perfiles
  for each row when (new.anonimizado_en is not null and old.anonimizado_en is null)
  execute function privado.borrar_ficha_anonimizada();

-- Un equipo disuelto deja de buscar.
create function privado.borrar_anuncio_disuelto() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.anuncios_equipos a where a.equipo_id = new.id;
  return new;
end;
$$;

create trigger equipos_borrar_anuncio after update of disuelto_en on public.equipos
  for each row when (new.disuelto_en is not null and old.disuelto_en is null)
  execute function privado.borrar_anuncio_disuelto();

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.anuncios_equipos enable row level security;
alter table public.fichas_jugadores enable row level security;
create policy anuncios_equipos_leer on public.anuncios_equipos
  for select to anon, authenticated using (true);
create policy fichas_jugadores_leer on public.fichas_jugadores
  for select to anon, authenticated using (true);
revoke all on public.anuncios_equipos, public.fichas_jugadores
  from public, anon, authenticated, service_role;
grant select on public.anuncios_equipos, public.fichas_jugadores
  to anon, authenticated, service_role;

revoke execute on function
  privado.exigir_servidores(text[]),
  privado.publicar_anuncio_equipo(bigint, text[], text[], text, text[], smallint, smallint),
  privado.retirar_anuncio_equipo(bigint),
  privado.publicar_ficha(text[], text[], text[], text),
  privado.retirar_ficha(),
  privado.invitar_jugador(bigint, uuid, text, text, text),
  privado.borrar_ficha_anonimizada(),
  privado.borrar_anuncio_disuelto(),
  public.invitar_jugador(bigint, uuid, text, text, text),
  public.publicar_anuncio_equipo(bigint, text[], text[], text, text[], smallint, smallint),
  public.retirar_anuncio_equipo(bigint),
  public.publicar_ficha(text[], text[], text[], text),
  public.retirar_ficha()
from public, anon, authenticated, service_role;

grant execute on function
  privado.publicar_anuncio_equipo(bigint, text[], text[], text, text[], smallint, smallint),
  privado.retirar_anuncio_equipo(bigint),
  privado.publicar_ficha(text[], text[], text[], text),
  privado.retirar_ficha(),
  privado.invitar_jugador(bigint, uuid, text, text, text),
  public.invitar_jugador(bigint, uuid, text, text, text),
  public.publicar_anuncio_equipo(bigint, text[], text[], text, text[], smallint, smallint),
  public.retirar_anuncio_equipo(bigint),
  public.publicar_ficha(text[], text[], text[], text),
  public.retirar_ficha()
to authenticated;
