-- Redes sociales del perfil público (roadmap, 30 nov 2026).
-- Se guarda el usuario, no el enlace: la app arma la URL de cada red, así que
-- nadie puede poner un enlace a otro sitio en su perfil.

create table public.redes_perfiles (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.perfiles (id),
  red text not null,
  usuario text not null,
  creado_en timestamptz not null default now(),
  constraint redes_perfiles_red_ck
    check (red in ('twitch', 'youtube', 'kick', 'x', 'tiktok', 'instagram')),
  constraint redes_perfiles_usuario_ck check (usuario ~ '^[A-Za-z0-9_.-]{1,40}$'),
  constraint redes_perfiles_perfil_red_uk unique (perfil_id, red)
);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Reemplaza todas las redes del usuario: una red vacía o nula se quita.
create function privado.guardar_redes_perfil(p_redes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := (select auth.uid());
begin
  if jsonb_typeof(p_redes) is distinct from 'object' then
    raise exception 'Las redes deben ser un objeto' using errcode = '22023';
  end if;

  -- Bloquea el perfil: espera a una anonimización en curso y evita que dos
  -- guardados a la vez choquen.
  perform 1 from public.perfiles p
  where p.id = v_perfil_id and p.anonimizado_en is null
  for no key update;
  if not found then
    raise exception 'El perfil no existe o ya está anonimizado';
  end if;

  delete from public.redes_perfiles r where r.perfil_id = v_perfil_id;
  insert into public.redes_perfiles (perfil_id, red, usuario)
  select v_perfil_id, e.key, e.value
  from jsonb_each_text(p_redes) e
  where e.value <> '';
end;
$$;

create function public.guardar_redes_perfil(p_redes jsonb) returns void
language sql security invoker set search_path = ''
as $$ select privado.guardar_redes_perfil(p_redes); $$;

-- La versión de notificaciones, más el borrado de las redes.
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
      and j.es_capitan and j.salida_en is null;
    if found then
      raise exception 'Transfiere la capitanía o disuelve tus equipos antes';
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

-- ---------------------------------------------------------------------------
-- Seguridad (D13). Primero se quita todo; luego se concede lo mínimo.
-- Nadie escribe en la tabla: solo la función, y solo las propias.
-- ---------------------------------------------------------------------------

alter table public.redes_perfiles enable row level security;

create policy redes_perfiles_leer on public.redes_perfiles
  for select to anon, authenticated using (true);

revoke all on public.redes_perfiles from public, anon, authenticated, service_role;
grant select on public.redes_perfiles to anon, authenticated;

revoke execute on function
  privado.guardar_redes_perfil(jsonb),
  public.guardar_redes_perfil(jsonb)
from public, anon, authenticated, service_role;

grant execute on function
  privado.guardar_redes_perfil(jsonb),
  public.guardar_redes_perfil(jsonb)
to authenticated;
