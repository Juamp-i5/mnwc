-- Invitaciones por enlace (pedido de Carlos, 1 dic 2026).
--
-- - El propietario o un manager crean un enlace que se comparte. Sirve sin
--   límite de usos y sin elegir tipo ni rol.
-- - Quien entra con él queda "sin asignar": está en el equipo, pero no cuenta
--   como titular ni suplente hasta que el propietario o un manager le asignen
--   tipo y rol (con cambiar_rol_jugador, como cualquier cambio de rol).
-- - Supuestos: el enlace no caduca; hay uno activo por equipo y crear otro
--   desactiva el anterior. La invitación por nombre de usuario se queda.

-- ---------------------------------------------------------------------------
-- Miembros sin asignar
-- ---------------------------------------------------------------------------

-- Inscripciones, cobertura de cuentas y rango del equipo ya filtran por
-- 'titular' y 'suplente', así que un miembro sin asignar no cuenta en ellos.
alter table public.jugadores_equipos
  drop constraint jugadores_equipos_tipo_ck,
  add constraint jugadores_equipos_tipo_ck
    check (tipo in ('titular', 'suplente', 'staff', 'sin_asignar')),
  drop constraint jugadores_equipos_rol_obligatorio_ck,
  add constraint jugadores_equipos_rol_obligatorio_ck
    check (tipo in ('staff', 'sin_asignar') or rol_juego is not null);

-- ---------------------------------------------------------------------------
-- Enlaces
-- ---------------------------------------------------------------------------

-- Se guarda el código, no un hash: el propietario o un manager vuelven a
-- copiarlo. Solo ellos lo leen; quien lo recibe solo ve a qué equipo entra.
create table public.enlaces_invitacion_equipos (
  id bigint generated always as identity primary key,
  equipo_id bigint not null references public.equipos (id),
  codigo text not null,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  desactivado_por uuid references public.perfiles (id),
  desactivado_en timestamptz,
  constraint enlaces_invitacion_equipos_codigo_uk unique (codigo),
  -- 32 caracteres hexadecimales: 122 bits al azar, imposibles de adivinar.
  constraint enlaces_invitacion_equipos_codigo_ck check (codigo ~ '^[0-9a-f]{32}$'),
  constraint enlaces_invitacion_equipos_desactivado_ck check (
    (desactivado_por is null) = (desactivado_en is null)
    and desactivado_en >= creado_en
  )
);
create unique index enlaces_invitacion_equipos_activo_uk
  on public.enlaces_invitacion_equipos (equipo_id) where desactivado_en is null;
create index enlaces_invitacion_equipos_equipo_id_ix
  on public.enlaces_invitacion_equipos (equipo_id);
create index enlaces_invitacion_equipos_creado_por_ix
  on public.enlaces_invitacion_equipos (creado_por);
create index enlaces_invitacion_equipos_desactivado_por_ix
  on public.enlaces_invitacion_equipos (desactivado_por);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

create function privado.desactivar_enlace(p_equipo_id bigint, p_actor_id uuid)
returns void
language sql set search_path = '' as $$
  update public.enlaces_invitacion_equipos l
  set desactivado_en = now(), desactivado_por = p_actor_id
  where l.equipo_id = p_equipo_id and l.desactivado_en is null;
$$;

-- Devuelve el código del enlace nuevo; el anterior deja de servir.
create function privado.crear_enlace_invitacion(p_equipo_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_codigo text;
begin
  perform privado.desactivar_enlace(p_equipo_id, v_actor_id);
  insert into public.enlaces_invitacion_equipos (equipo_id, codigo, creado_por)
  values (p_equipo_id, replace(gen_random_uuid()::text, '-', ''), v_actor_id)
  returning codigo into v_codigo;
  return v_codigo;
end;
$$;

create function privado.desactivar_enlace_invitacion(p_equipo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.desactivar_enlace(
    p_equipo_id, privado.bloquear_equipo_como_capitan(p_equipo_id));
end;
$$;

-- Quien recibe el enlace ve a qué equipo entra antes de unirse. Equipos y
-- miembros ya son públicos; el código solo dice cuál.
create function privado.ver_enlace_invitacion(p_codigo text)
returns table (equipo_id bigint, nombre text, slug text, logo_ruta text, ya_es_miembro boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.nombre, e.slug, e.logo_ruta,
    exists (
      select 1 from public.jugadores_equipos j
      where j.equipo_id = e.id and j.perfil_id = (select auth.uid()) and j.salida_en is null
    )
  from public.enlaces_invitacion_equipos l
  join public.equipos e on e.id = l.equipo_id
  where l.codigo = p_codigo and l.desactivado_en is null and e.disuelto_en is null;
$$;

-- Devuelve el slug del equipo, para llevar al jugador a su página.
create function privado.unirse_con_enlace(p_codigo text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_equipo_id bigint;
  v_slug text;
begin
  select l.equipo_id into v_equipo_id
  from public.enlaces_invitacion_equipos l
  where l.codigo = p_codigo and l.desactivado_en is null;
  if v_equipo_id is null then
    raise exception 'Este enlace ya no sirve';
  end if;

  -- Equipo antes que enlace; después se relee, pudo cambiar mientras tanto.
  perform 1 from public.equipos e
  where e.id = v_equipo_id and e.disuelto_en is null
  for update;
  perform 1 from public.enlaces_invitacion_equipos l
  join public.equipos e on e.id = l.equipo_id
  where l.codigo = p_codigo and l.desactivado_en is null and e.disuelto_en is null;
  if not found then
    raise exception 'Este enlace ya no sirve';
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

  select e.slug into v_slug from public.equipos e where e.id = v_equipo_id;
  return v_slug;
end;
$$;

-- ---------------------------------------------------------------------------
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

create function public.crear_enlace_invitacion(p_equipo_id bigint) returns text
language sql security invoker set search_path = ''
as $$ select privado.crear_enlace_invitacion(p_equipo_id); $$;

create function public.desactivar_enlace_invitacion(p_equipo_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.desactivar_enlace_invitacion(p_equipo_id); $$;

create function public.ver_enlace_invitacion(p_codigo text)
returns table (equipo_id bigint, nombre text, slug text, logo_ruta text, ya_es_miembro boolean)
language sql stable security invoker set search_path = ''
as $$ select * from privado.ver_enlace_invitacion(p_codigo); $$;

create function public.unirse_con_enlace(p_codigo text) returns text
language sql security invoker set search_path = ''
as $$ select privado.unirse_con_enlace(p_codigo); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13)
-- ---------------------------------------------------------------------------

revoke all on public.enlaces_invitacion_equipos from public, anon, authenticated, service_role;
grant select on public.enlaces_invitacion_equipos to authenticated, service_role;

revoke execute on function
  privado.desactivar_enlace(bigint, uuid),
  privado.crear_enlace_invitacion(bigint),
  privado.desactivar_enlace_invitacion(bigint),
  privado.ver_enlace_invitacion(text),
  privado.unirse_con_enlace(text),
  public.crear_enlace_invitacion(bigint),
  public.desactivar_enlace_invitacion(bigint),
  public.ver_enlace_invitacion(text),
  public.unirse_con_enlace(text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.crear_enlace_invitacion(bigint),
  privado.desactivar_enlace_invitacion(bigint),
  privado.ver_enlace_invitacion(text),
  privado.unirse_con_enlace(text),
  public.crear_enlace_invitacion(bigint),
  public.desactivar_enlace_invitacion(bigint),
  public.ver_enlace_invitacion(text),
  public.unirse_con_enlace(text)
to authenticated;

alter table public.enlaces_invitacion_equipos enable row level security;

create policy enlaces_invitacion_equipos_leer on public.enlaces_invitacion_equipos
  for select to authenticated
  using (
    equipo_id in (select privado.equipos_que_capitaneo())
    or (select privado.es_admin())
  );
