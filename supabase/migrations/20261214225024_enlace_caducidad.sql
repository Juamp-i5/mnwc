-- Enlace de invitación con caducidad y 20 entradas (decidido con Carlos, 12 dic 2026).
--
-- - Quien crea el enlace elige cuándo caduca. Supuesto: 1, 7 o 30 días, o sin
--   caducidad; 7 por defecto, así el código publicado que la llama sin días
--   sigue funcionando.
-- - Cada enlace sirve para 20 entradas como máximo. Las entradas son eventos:
--   se guardan y se cuentan, no se lleva un contador. Si alguien entra, sale y
--   vuelve a entrar con el mismo enlace, son dos entradas (supuesto).
-- - Los enlaces que ya existían quedan sin caducidad y cuentan desde ahora.

alter table public.enlaces_invitacion_equipos
  add column caduca_en timestamptz,
  add constraint enlaces_invitacion_equipos_caduca_ck check (caduca_en > creado_en);

create table public.entradas_enlaces_invitacion (
  id bigint generated always as identity primary key,
  enlace_id bigint not null references public.enlaces_invitacion_equipos (id),
  perfil_id uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now()
);
create index entradas_enlaces_invitacion_enlace_id_ix
  on public.entradas_enlaces_invitacion (enlace_id);
create index entradas_enlaces_invitacion_perfil_id_ix
  on public.entradas_enlaces_invitacion (perfil_id);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Si el enlace sirve todavía: activo, sin caducar y de un equipo vigente. Las
-- 20 entradas se revisan aparte, para dar un mensaje propio al unirse.
create function privado.enlace_vigente(p_codigo text) returns bigint
language sql stable set search_path = '' as $$
  select l.id from public.enlaces_invitacion_equipos l
  join public.equipos e on e.id = l.equipo_id
  where l.codigo = p_codigo and l.desactivado_en is null and e.disuelto_en is null
    and (l.caduca_en is null or l.caduca_en > now());
$$;

create function privado.entradas_de_enlace(p_enlace_id bigint) returns bigint
language sql stable set search_path = '' as $$
  select count(*) from public.entradas_enlaces_invitacion x where x.enlace_id = p_enlace_id;
$$;

drop function public.crear_enlace_invitacion(bigint);
drop function privado.crear_enlace_invitacion(bigint);

-- Devuelve el código del enlace nuevo; el anterior deja de servir. p_dias nulo:
-- sin caducidad.
create function privado.crear_enlace_invitacion(p_equipo_id bigint, p_dias integer default 7)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_codigo text;
begin
  if p_dias not in (1, 7, 30) then
    raise exception 'Elige 1, 7 o 30 días, o sin caducidad';
  end if;
  perform privado.desactivar_enlace(p_equipo_id, v_actor_id);
  insert into public.enlaces_invitacion_equipos (equipo_id, codigo, creado_por, caduca_en)
  values (p_equipo_id, replace(gen_random_uuid()::text, '-', ''), v_actor_id,
    now() + make_interval(days => p_dias))
  returning codigo into v_codigo;
  return v_codigo;
end;
$$;

create function public.crear_enlace_invitacion(p_equipo_id bigint, p_dias integer default 7)
returns text
language sql security invoker set search_path = ''
as $$ select privado.crear_enlace_invitacion(p_equipo_id, p_dias); $$;

-- Un enlace agotado o caducado no muestra el equipo: la página dice que ya no sirve.
create or replace function privado.ver_enlace_invitacion(p_codigo text)
returns table (equipo_id bigint, nombre text, slug text, logo_ruta text, ya_es_miembro boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.nombre, e.slug, e.logo_ruta,
    exists (
      select 1 from public.jugadores_equipos j
      where j.equipo_id = e.id and j.perfil_id = (select auth.uid()) and j.salida_en is null
    )
  from public.enlaces_invitacion_equipos l
  join public.equipos e on e.id = l.equipo_id
  where l.id = privado.enlace_vigente(p_codigo)
    and privado.entradas_de_enlace(l.id) < 20;
$$;

create or replace function privado.unirse_con_enlace(p_codigo text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_enlace_id bigint;
  v_equipo_id bigint;
  v_slug text;
begin
  select l.equipo_id into v_equipo_id
  from public.enlaces_invitacion_equipos l
  where l.codigo = p_codigo and l.desactivado_en is null;
  if v_equipo_id is null then
    raise exception 'Este enlace ya no sirve';
  end if;

  -- Equipo antes que enlace; después se relee, pudo cambiar mientras tanto. El
  -- bloqueo del equipo también ordena las entradas: dos a la vez no pasan de 20.
  perform 1 from public.equipos e
  where e.id = v_equipo_id and e.disuelto_en is null
  for update;
  v_enlace_id := privado.enlace_vigente(p_codigo);
  if v_enlace_id is null then
    raise exception 'Este enlace ya no sirve';
  end if;
  if privado.entradas_de_enlace(v_enlace_id) >= 20 then
    raise exception 'Este enlace ya se usó 20 veces';
  end if;

  perform 1 from public.jugadores_equipos j
  where j.equipo_id = v_equipo_id and j.perfil_id = v_perfil_id and j.salida_en is null;
  if found then
    raise exception 'Ya estás en este equipo';
  end if;

  -- Si ya lo habían invitado por nombre, esa invitación sobra.
  update public.invitaciones_equipos i
  set estado = 'cancelada', respondida_en = now()
  where i.equipo_id = v_equipo_id and i.perfil_id = v_perfil_id and i.estado = 'pendiente';

  perform privado.abrir_membresia(
    v_equipo_id, v_perfil_id, 'sin_asignar', null, false, v_perfil_id);
  insert into public.entradas_enlaces_invitacion (enlace_id, perfil_id)
  values (v_enlace_id, v_perfil_id);

  select e.slug into v_slug from public.equipos e where e.id = v_equipo_id;
  return v_slug;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos (D13). create or replace conserva los permisos anteriores.
-- ---------------------------------------------------------------------------

revoke all on public.entradas_enlaces_invitacion from public, anon, authenticated, service_role;
grant select on public.entradas_enlaces_invitacion to authenticated, service_role;

revoke execute on function
  privado.enlace_vigente(text),
  privado.entradas_de_enlace(bigint),
  privado.crear_enlace_invitacion(bigint, integer),
  public.crear_enlace_invitacion(bigint, integer)
from public, anon, authenticated, service_role;

grant execute on function
  privado.crear_enlace_invitacion(bigint, integer),
  public.crear_enlace_invitacion(bigint, integer)
to authenticated;

alter table public.entradas_enlaces_invitacion enable row level security;

-- Quien administra el equipo ve cuántos entraron con sus enlaces.
create policy entradas_enlaces_invitacion_leer on public.entradas_enlaces_invitacion
  for select to authenticated
  using (
    enlace_id in (
      select l.id from public.enlaces_invitacion_equipos l
      where l.equipo_id in (select privado.equipos_que_capitaneo())
    )
    or (select privado.es_admin())
  );
