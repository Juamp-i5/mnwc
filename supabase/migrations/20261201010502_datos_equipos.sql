-- Tag, enfoque y redes del equipo (roadmap, 30 nov 2026).
--
-- Supuestos:
-- - El tag tiene de 2 a 4 letras o números, en mayúsculas, y no se repite
--   entre equipos activos; uno disuelto lo deja libre.
-- - Enfoque: competitivo (por omisión), academia o colegial.
-- - Las redes son las del perfil: se guarda el usuario y la app arma el enlace.
-- - Solo el capitán edita, y no en un equipo disuelto.

alter table public.equipos
  add column tag text,
  add column enfoque text not null default 'competitivo',
  add constraint equipos_tag_ck check (tag ~ '^[A-Z0-9]{2,4}$'),
  add constraint equipos_enfoque_ck check (enfoque in ('competitivo', 'academia', 'colegial'));

create unique index equipos_tag_uk on public.equipos (tag) where disuelto_en is null;

create table public.redes_equipos (
  id bigint generated always as identity primary key,
  equipo_id bigint not null references public.equipos (id),
  red text not null,
  usuario text not null,
  creado_en timestamptz not null default now(),
  constraint redes_equipos_red_ck
    check (red in ('twitch', 'youtube', 'kick', 'x', 'tiktok', 'instagram')),
  constraint redes_equipos_usuario_ck check (usuario ~ '^[A-Za-z0-9_.-]{1,40}$'),
  constraint redes_equipos_equipo_red_uk unique (equipo_id, red)
);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Reemplaza tag, enfoque y todas las redes; un tag o una red vacíos se quitan.
create function privado.actualizar_datos_equipo(
  p_equipo_id bigint, p_tag text, p_enfoque text, p_redes jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_redes) is distinct from 'object' then
    raise exception 'Las redes deben ser un objeto' using errcode = '22023';
  end if;
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);

  update public.equipos e
  set tag = nullif(btrim(p_tag), ''), enfoque = p_enfoque
  where e.id = p_equipo_id;

  delete from public.redes_equipos r where r.equipo_id = p_equipo_id;
  insert into public.redes_equipos (equipo_id, red, usuario)
  select p_equipo_id, e.key, e.value
  from jsonb_each_text(p_redes) e
  where e.value <> '';
end;
$$;

create function public.actualizar_datos_equipo(
  p_equipo_id bigint, p_tag text, p_enfoque text, p_redes jsonb
) returns void
language sql security invoker set search_path = ''
as $$ select privado.actualizar_datos_equipo(p_equipo_id, p_tag, p_enfoque, p_redes); $$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13). Primero se quita todo; luego se concede lo mínimo.
-- ---------------------------------------------------------------------------

alter table public.redes_equipos enable row level security;

create policy redes_equipos_leer on public.redes_equipos
  for select to anon, authenticated using (true);

revoke all on public.redes_equipos from public, anon, authenticated, service_role;
grant select on public.redes_equipos to anon, authenticated, service_role;

revoke execute on function
  privado.actualizar_datos_equipo(bigint, text, text, jsonb),
  public.actualizar_datos_equipo(bigint, text, text, jsonb)
from public, anon, authenticated, service_role;

grant execute on function
  privado.actualizar_datos_equipo(bigint, text, text, jsonb),
  public.actualizar_datos_equipo(bigint, text, text, jsonb)
to authenticated;
