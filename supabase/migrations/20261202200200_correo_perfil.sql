-- Correo del perfil (decidido con Carlos, 2 dic 2026).
--
-- El correo es el de la cuenta (auth.users.email): el de Google o Discord con
-- que entró, y con el que también puede entrar por enlace. No se copia a
-- public: lo ven solo el jugador y los admins, que lo usan para soporte.

create function privado.correo_de_perfil(p_perfil_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_perfil_id is distinct from (select auth.uid()) and not (select privado.es_admin()) then
    raise exception 'Solo el jugador o un admin ven su correo' using errcode = '42501';
  end if;
  return (select u.email from auth.users u where u.id = p_perfil_id);
end;
$$;

create function public.correo_de_perfil(p_perfil_id uuid) returns text
language sql stable security invoker set search_path = ''
as $$ select privado.correo_de_perfil(p_perfil_id); $$;

revoke execute on function
  privado.correo_de_perfil(uuid),
  public.correo_de_perfil(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  privado.correo_de_perfil(uuid),
  public.correo_de_perfil(uuid)
to authenticated;
