-- Calendario de equipos (roadmap de Carlos, 30 nov 2026; decidido 1 dic 2026).
--
-- - Eventos de equipo de una sola vez (entrenamiento, reunión, revisión de
--   VODs): título, inicio, fin y nota. Los crea, edita y borra el propietario
--   o un manager; los ven solo los miembros activos del equipo. Supuesto: sin
--   repetición semanal.
-- - Para que cada miembro vea su calendario, los miembros activos ven las
--   scrims de su equipo (fecha, formato y rival). El contacto del rival sigue
--   siendo solo para quien administra (privado.contacto_scrim no cambia).

create table public.eventos_equipos (
  id bigint generated always as identity primary key,
  equipo_id bigint not null references public.equipos (id),
  titulo text not null,
  inicio_en timestamptz not null,
  fin_en timestamptz not null,
  nota text,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint eventos_equipos_titulo_ck check (
    char_length(titulo) between 1 and 80 and titulo = btrim(titulo)),
  -- Un evento cabe en un día de juego: hasta 12 horas.
  constraint eventos_equipos_horario_ck check (
    fin_en > inicio_en and fin_en - inicio_en <= interval '12 hours'),
  constraint eventos_equipos_nota_ck check (
    char_length(nota) between 1 and 500 and nota = btrim(nota))
);
-- El calendario pide los eventos de un equipo en una semana.
create index eventos_equipos_equipo_inicio_ix on public.eventos_equipos (equipo_id, inicio_en);
create index eventos_equipos_creado_por_ix on public.eventos_equipos (creado_por);

create trigger eventos_equipos_actualizado_en before update on public.eventos_equipos
  for each row execute function privado.fijar_actualizado_en();

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Equipos activos en los que el usuario es miembro activo, con o sin cargo.
create function privado.mis_equipos() returns setof bigint
language sql stable security definer set search_path = '' as $$
  select j.equipo_id
  from public.jugadores_equipos j
  join public.equipos e on e.id = j.equipo_id
  join public.perfiles p on p.id = j.perfil_id
  where j.perfil_id = (select auth.uid())
    and j.salida_en is null
    and e.disuelto_en is null
    and p.anonimizado_en is null;
$$;

create function privado.exigir_evento_futuro(p_fin_en timestamptz) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_fin_en <= now() then
    raise exception 'El evento ya terminó';
  end if;
end;
$$;

create function privado.crear_evento_equipo(
  p_equipo_id bigint, p_titulo text, p_inicio_en timestamptz, p_fin_en timestamptz,
  p_nota text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_evento_id bigint;
begin
  perform privado.exigir_evento_futuro(p_fin_en);
  insert into public.eventos_equipos (equipo_id, titulo, inicio_en, fin_en, nota, creado_por)
  values (p_equipo_id, btrim(p_titulo), p_inicio_en, p_fin_en, nullif(btrim(p_nota), ''),
    v_perfil_id)
  returning id into v_evento_id;
  return v_evento_id;
end;
$$;

-- Bloquea el equipo del evento como quien lo administra.
create function privado.bloquear_evento_como_capitan(p_evento_id bigint) returns void
language plpgsql set search_path = '' as $$
declare
  v_equipo_id bigint;
begin
  select ev.equipo_id into v_equipo_id from public.eventos_equipos ev where ev.id = p_evento_id;
  if v_equipo_id is null then
    raise exception 'El evento no existe';
  end if;
  perform privado.bloquear_equipo_como_capitan(v_equipo_id);
end;
$$;

create function privado.editar_evento_equipo(
  p_evento_id bigint, p_titulo text, p_inicio_en timestamptz, p_fin_en timestamptz,
  p_nota text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.bloquear_evento_como_capitan(p_evento_id);
  perform privado.exigir_evento_futuro(p_fin_en);
  update public.eventos_equipos ev set
    titulo = btrim(p_titulo), inicio_en = p_inicio_en, fin_en = p_fin_en,
    nota = nullif(btrim(p_nota), '')
  where ev.id = p_evento_id;
end;
$$;

create function privado.borrar_evento_equipo(p_evento_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.bloquear_evento_como_capitan(p_evento_id);
  delete from public.eventos_equipos ev where ev.id = p_evento_id;
end;
$$;

create function public.crear_evento_equipo(
  p_equipo_id bigint, p_titulo text, p_inicio_en timestamptz, p_fin_en timestamptz,
  p_nota text default null
) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.crear_evento_equipo(p_equipo_id, p_titulo, p_inicio_en, p_fin_en, p_nota); $$;

create function public.editar_evento_equipo(
  p_evento_id bigint, p_titulo text, p_inicio_en timestamptz, p_fin_en timestamptz,
  p_nota text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.editar_evento_equipo(p_evento_id, p_titulo, p_inicio_en, p_fin_en, p_nota); $$;

create function public.borrar_evento_equipo(p_evento_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.borrar_evento_equipo(p_evento_id); $$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.eventos_equipos enable row level security;
create policy eventos_equipos_leer on public.eventos_equipos
  for select to authenticated
  using (equipo_id in (select privado.mis_equipos()));
revoke all on public.eventos_equipos from public, anon, authenticated, service_role;
grant select on public.eventos_equipos to authenticated, service_role;

-- Los miembros ven las scrims de su equipo; antes, solo quien lo administraba.
drop policy scrims_leer on public.scrims;
create policy scrims_leer on public.scrims
  for select to authenticated
  using (
    estado = 'disponible'
    or equipo_anfitrion_id in (select privado.mis_equipos())
    or equipo_rival_id in (select privado.mis_equipos())
    or (select privado.es_admin())
  );

revoke execute on function
  privado.mis_equipos(),
  privado.exigir_evento_futuro(timestamptz),
  privado.crear_evento_equipo(bigint, text, timestamptz, timestamptz, text),
  privado.bloquear_evento_como_capitan(bigint),
  privado.editar_evento_equipo(bigint, text, timestamptz, timestamptz, text),
  privado.borrar_evento_equipo(bigint),
  public.crear_evento_equipo(bigint, text, timestamptz, timestamptz, text),
  public.editar_evento_equipo(bigint, text, timestamptz, timestamptz, text),
  public.borrar_evento_equipo(bigint)
from public, anon, authenticated, service_role;

grant execute on function
  privado.mis_equipos(),
  privado.crear_evento_equipo(bigint, text, timestamptz, timestamptz, text),
  privado.editar_evento_equipo(bigint, text, timestamptz, timestamptz, text),
  privado.borrar_evento_equipo(bigint),
  public.crear_evento_equipo(bigint, text, timestamptz, timestamptz, text),
  public.editar_evento_equipo(bigint, text, timestamptz, timestamptz, text),
  public.borrar_evento_equipo(bigint)
to authenticated;
