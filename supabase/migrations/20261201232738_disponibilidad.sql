-- Disponibilidad por bloques de hora (roadmap de Carlos, 30 nov 2026;
-- decidido 1 dic 2026).
--
-- - Cada jugador marca bloques de su semana como disponible, quizás u
--   ocupado, con una nota opcional. Sirve para que su equipo encuentre una
--   hora en que todos puedan.
-- - Supuesto: la disponibilidad no es pública. La ven el dueño y sus
--   compañeros de algún equipo activo.
-- - Los bloques de un jugador no se enciman; para cambiar uno, se borra y se
--   vuelve a marcar.
-- - Al eliminar la cuenta, sus bloques se borran: describen su rutina.

create extension if not exists btree_gist with schema extensions;

create table public.bloques_disponibilidad (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.perfiles (id),
  inicio_en timestamptz not null,
  fin_en timestamptz not null,
  estado text not null,
  nota text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint bloques_disponibilidad_horario_ck check (
    fin_en > inicio_en and fin_en - inicio_en <= interval '24 hours'),
  constraint bloques_disponibilidad_estado_ck check (
    estado in ('disponible', 'quizas', 'ocupado')),
  constraint bloques_disponibilidad_nota_ck check (
    char_length(nota) between 1 and 200 and nota = btrim(nota)),
  -- También sirve de índice para pedir los bloques de un jugador por fecha.
  constraint bloques_disponibilidad_horario_uk exclude using gist (
    perfil_id with =, tstzrange(inicio_en, fin_en) with &&)
);

create trigger bloques_disponibilidad_actualizado_en
  before update on public.bloques_disponibilidad
  for each row execute function privado.fijar_actualizado_en();

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Quienes comparten con el usuario algún equipo activo, sin contarlo a él.
create function privado.mis_companeros() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct j.perfil_id
  from public.jugadores_equipos j
  join public.perfiles p on p.id = j.perfil_id
  where j.equipo_id in (select privado.mis_equipos())
    and j.salida_en is null
    and j.perfil_id <> (select auth.uid())
    and p.anonimizado_en is null;
$$;

create function privado.marcar_disponibilidad(
  p_inicio_en timestamptz, p_fin_en timestamptz, p_estado text, p_nota text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
  v_bloque_id bigint;
begin
  if p_fin_en <= now() then
    raise exception 'Ese horario ya pasó';
  end if;
  insert into public.bloques_disponibilidad (perfil_id, inicio_en, fin_en, estado, nota)
  values (v_perfil_id, p_inicio_en, p_fin_en, p_estado, nullif(btrim(p_nota), ''))
  returning id into v_bloque_id;
  return v_bloque_id;
end;
$$;

create function privado.borrar_disponibilidad(p_bloque_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
begin
  delete from public.bloques_disponibilidad b
  where b.id = p_bloque_id and b.perfil_id = v_perfil_id;
  if not found then
    raise exception 'El bloque no existe';
  end if;
end;
$$;

create function public.marcar_disponibilidad(
  p_inicio_en timestamptz, p_fin_en timestamptz, p_estado text, p_nota text default null
) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.marcar_disponibilidad(p_inicio_en, p_fin_en, p_estado, p_nota); $$;

create function public.borrar_disponibilidad(p_bloque_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.borrar_disponibilidad(p_bloque_id); $$;

-- Al anonimizar un perfil, sus bloques se borran.
create function privado.borrar_disponibilidad_anonimizada() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.bloques_disponibilidad b where b.perfil_id = new.id;
  return new;
end;
$$;

create trigger perfiles_borrar_disponibilidad after update of anonimizado_en on public.perfiles
  for each row when (new.anonimizado_en is not null and old.anonimizado_en is null)
  execute function privado.borrar_disponibilidad_anonimizada();

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.bloques_disponibilidad enable row level security;
create policy bloques_disponibilidad_leer on public.bloques_disponibilidad
  for select to authenticated
  using (
    perfil_id = (select auth.uid())
    or perfil_id in (select privado.mis_companeros())
  );
revoke all on public.bloques_disponibilidad from public, anon, authenticated, service_role;
grant select on public.bloques_disponibilidad to authenticated, service_role;

revoke execute on function
  privado.mis_companeros(),
  privado.marcar_disponibilidad(timestamptz, timestamptz, text, text),
  privado.borrar_disponibilidad(bigint),
  privado.borrar_disponibilidad_anonimizada(),
  public.marcar_disponibilidad(timestamptz, timestamptz, text, text),
  public.borrar_disponibilidad(bigint)
from public, anon, authenticated, service_role;

grant execute on function
  privado.mis_companeros(),
  privado.marcar_disponibilidad(timestamptz, timestamptz, text, text),
  privado.borrar_disponibilidad(bigint),
  public.marcar_disponibilidad(timestamptz, timestamptz, text, text),
  public.borrar_disponibilidad(bigint)
to authenticated;
