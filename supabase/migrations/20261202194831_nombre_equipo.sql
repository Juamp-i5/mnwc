-- Cambiar el nombre de un equipo (pedido de Carlos, 2 dic 2026).
--
-- Lo hace el propietario o un manager, como los demás datos del equipo.
-- Supuesto: el slug no cambia, para que los enlaces ya compartidos sigan
-- funcionando. equipos_nombre_ck y equipos_nombre_uk siguen validando el
-- largo y que no se repita entre equipos activos.

create function privado.cambiar_nombre_equipo(p_equipo_id bigint, p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);
  update public.equipos e
  set nombre = btrim(p_nombre), actualizado_en = now()
  where e.id = p_equipo_id;
end;
$$;

create function public.cambiar_nombre_equipo(p_equipo_id bigint, p_nombre text) returns void
language sql security invoker set search_path = ''
as $$ select privado.cambiar_nombre_equipo(p_equipo_id, p_nombre); $$;

revoke execute on function
  privado.cambiar_nombre_equipo(bigint, text),
  public.cambiar_nombre_equipo(bigint, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.cambiar_nombre_equipo(bigint, text),
  public.cambiar_nombre_equipo(bigint, text)
to authenticated;
