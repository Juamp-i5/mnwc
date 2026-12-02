-- Fecha de nacimiento y edad en el perfil público (decidido con Carlos, 1 dic 2026).
--
-- Siguen en perfiles_privados y ocultas por defecto: solo se ven si el jugador
-- lo activa. El celular nunca sale. Lo público se lee con nacimiento_publico,
-- porque RLS no puede abrir una columna de la fila y dejar cerrada la otra.

alter table public.perfiles_privados
  add column mostrar_nacimiento boolean not null default false,
  add constraint perfiles_privados_mostrar_nacimiento_ck
    check (not mostrar_nacimiento or fecha_nacimiento is not null);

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
  set nacionalidad = nullif(p_nacionalidad, ''), servidor_principal = nullif(p_servidor, '')
  where p.id = v_perfil_id;

  delete from public.perfiles_idiomas i where i.perfil_id = v_perfil_id;
  insert into public.perfiles_idiomas (perfil_id, idioma)
  select distinct v_perfil_id, x from unnest(coalesce(p_idiomas, '{}')) x;

  if p_fecha_nacimiento is null and nullif(p_celular, '') is null then
    delete from public.perfiles_privados pr where pr.perfil_id = v_perfil_id;
  else
    insert into public.perfiles_privados as pr
      (perfil_id, fecha_nacimiento, celular, mostrar_nacimiento)
    values (v_perfil_id, p_fecha_nacimiento, nullif(p_celular, ''), coalesce(p_mostrar_nacimiento, false))
    on conflict (perfil_id) do update set
      fecha_nacimiento = excluded.fecha_nacimiento,
      celular = excluded.celular,
      mostrar_nacimiento = excluded.mostrar_nacimiento,
      actualizado_en = now();
  end if;
end;
$$;

-- La fecha de nacimiento, solo si su dueño la hizo pública; si no, nulo.
-- Excepción a D10: es SECURITY DEFINER en public porque anon no tiene acceso
-- a privado, y darle ese acceso abriría más de lo necesario. Solo devuelve la
-- fecha que su dueño decidió mostrar.
create function public.nacimiento_publico(p_perfil_id uuid) returns date
language sql stable security definer set search_path = '' as $$
  select pr.fecha_nacimiento
  from public.perfiles_privados pr
  join public.perfiles p on p.id = pr.perfil_id
  where pr.perfil_id = p_perfil_id and pr.mostrar_nacimiento and p.anonimizado_en is null;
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

-- ---------------------------------------------------------------------------
-- Permisos (D13)
-- ---------------------------------------------------------------------------

revoke execute on function
  privado.actualizar_datos_perfil(text, text, text[], date, text, boolean),
  public.actualizar_datos_perfil(text, text, text[], date, text, boolean),
  public.nacimiento_publico(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  privado.actualizar_datos_perfil(text, text, text[], date, text, boolean),
  public.actualizar_datos_perfil(text, text, text[], date, text, boolean)
to authenticated;

-- Es público como el resto del perfil: también para quien no tiene sesión.
grant execute on function public.nacimiento_publico(uuid)
to anon, authenticated, service_role;
