-- Fecha de nacimiento y edad en el perfil público (decidido con Carlos, 1 dic 2026).
--
-- La fecha sigue en perfiles_privados. Si el jugador decide mostrarla, una
-- copia va en perfiles.fecha_nacimiento_publica, que es pública como el resto
-- del perfil. Es una copia a propósito: RLS no puede abrir una columna de la
-- fila privada y dejar cerrado el celular, y el proyecto no tiene funciones
-- SECURITY DEFINER en public ni que ejecute anon. Solo actualizar_datos_perfil
-- escribe las dos, así que no se desalinean.

alter table public.perfiles
  add column fecha_nacimiento_publica date,
  add constraint perfiles_fecha_nacimiento_publica_ck
    check (fecha_nacimiento_publica >= '1900-01-01');

-- p_mostrar_nacimiento con default: el código publicado antes de esta
-- migración la sigue llamando sin él.
drop function public.actualizar_datos_perfil(text, text, text[], date, text);
drop function privado.actualizar_datos_perfil(text, text, text[], date, text);

-- Reemplaza todo: un dato nulo o vacío se quita.
create function privado.actualizar_datos_perfil(
  p_nacionalidad text default null, p_servidor text default null,
  p_idiomas text[] default '{}', p_fecha_nacimiento date default null,
  p_celular text default null, p_mostrar_nacimiento boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
begin
  if p_fecha_nacimiento > current_date then
    raise exception 'La fecha de nacimiento no puede ser futura';
  end if;
  if p_mostrar_nacimiento and p_fecha_nacimiento is null then
    raise exception 'Pon tu fecha de nacimiento para mostrarla';
  end if;

  update public.perfiles p
  set nacionalidad = nullif(p_nacionalidad, ''), servidor_principal = nullif(p_servidor, ''),
      fecha_nacimiento_publica = case when p_mostrar_nacimiento then p_fecha_nacimiento end
  where p.id = v_perfil_id;

  delete from public.perfiles_idiomas i where i.perfil_id = v_perfil_id;
  insert into public.perfiles_idiomas (perfil_id, idioma)
  select distinct v_perfil_id, x from unnest(coalesce(p_idiomas, '{}')) x;

  if p_fecha_nacimiento is null and nullif(p_celular, '') is null then
    delete from public.perfiles_privados pr where pr.perfil_id = v_perfil_id;
  else
    insert into public.perfiles_privados as pr (perfil_id, fecha_nacimiento, celular)
    values (v_perfil_id, p_fecha_nacimiento, nullif(p_celular, ''))
    on conflict (perfil_id) do update set
      fecha_nacimiento = excluded.fecha_nacimiento,
      celular = excluded.celular,
      actualizado_en = now();
  end if;
end;
$$;

create function public.actualizar_datos_perfil(
  p_nacionalidad text default null, p_servidor text default null,
  p_idiomas text[] default '{}', p_fecha_nacimiento date default null,
  p_celular text default null, p_mostrar_nacimiento boolean default false
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.actualizar_datos_perfil(
    p_nacionalidad, p_servidor, p_idiomas, p_fecha_nacimiento, p_celular,
    p_mostrar_nacimiento);
$$;

-- La de perfil_completo, que además borra la fecha pública.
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
      and j.cargo = 'propietario' and j.salida_en is null;
    if found then
      raise exception 'Pasa la propiedad o disuelve tus equipos antes';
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

  -- Las redes, la foto y los datos personales identifican a la persona; no son
  -- historial. El archivo de la foto lo borra el servidor antes.
  delete from public.redes_perfiles r where r.perfil_id = p_perfil_id;
  update public.perfiles p
  set avatar_ruta = null, nacionalidad = null, servidor_principal = null,
      fecha_nacimiento_publica = null
  where p.id = p_perfil_id;
  delete from public.perfiles_idiomas i where i.perfil_id = p_perfil_id;
  delete from public.perfiles_privados pr where pr.perfil_id = p_perfil_id;

  perform privado.soltar_cuenta_riot(p_perfil_id, null);

  update privado.roles_plataforma r
  set revocado_en = now()
  where r.perfil_id = p_perfil_id and r.revocado_en is null;

  -- Al final: soltar la cuenta espera a quien esté cerrando la verificación.
  delete from public.notificaciones n where n.perfil_id = p_perfil_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos (D13). create or replace conserva los permisos anteriores.
-- ---------------------------------------------------------------------------

revoke execute on function
  privado.actualizar_datos_perfil(text, text, text[], date, text, boolean),
  public.actualizar_datos_perfil(text, text, text[], date, text, boolean)
from public, anon, authenticated, service_role;

grant execute on function
  privado.actualizar_datos_perfil(text, text, text[], date, text, boolean),
  public.actualizar_datos_perfil(text, text, text[], date, text, boolean)
to authenticated;
