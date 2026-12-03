-- Redes flexibles (decidido con Carlos, 1 dic 2026).
--
-- Un catálogo más amplio, con redes de Asia y de otras regiones; cada perfil o
-- equipo muestra solo las que agrega, hasta 8. El catálogo con sus enlaces vive
-- en lib/profile/social-networks.ts; aquí solo se aceptan sus códigos.

alter table public.redes_perfiles
  drop constraint redes_perfiles_red_ck,
  add constraint redes_perfiles_red_ck check (red in (
    'twitch', 'youtube', 'kick', 'x', 'tiktok', 'instagram', 'facebook', 'threads',
    'bluesky', 'reddit', 'telegram', 'steam',
    'bilibili', 'douyin', 'weibo', 'xiaohongshu', 'huya', 'douyu', 'kuaishou', 'qq', 'wechat',
    'soop', 'chzzk', 'kakaotalk', 'line', 'niconico',
    'vk', 'trovo'));

alter table public.redes_equipos
  drop constraint redes_equipos_red_ck,
  add constraint redes_equipos_red_ck check (red in (
    'twitch', 'youtube', 'kick', 'x', 'tiktok', 'instagram', 'facebook', 'threads',
    'bluesky', 'reddit', 'telegram', 'steam',
    'bilibili', 'douyin', 'weibo', 'xiaohongshu', 'huya', 'douyu', 'kuaishou', 'qq', 'wechat',
    'soop', 'chzzk', 'kakaotalk', 'line', 'niconico',
    'vk', 'trovo'));

-- Hasta 8 redes por perfil y por equipo. Un CHECK no cuenta filas: lo hace un
-- trigger. Las funciones que guardan ya bloquean el perfil o el equipo antes de
-- borrar e insertar, así que dos guardados no se cruzan.
create function privado.limitar_redes() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_total integer;
begin
  if tg_table_name = 'redes_perfiles' then
    select count(*) into v_total from public.redes_perfiles r where r.perfil_id = new.perfil_id;
  else
    select count(*) into v_total from public.redes_equipos r where r.equipo_id = new.equipo_id;
  end if;
  if v_total >= 8 then
    raise exception 'Puedes mostrar hasta 8 redes';
  end if;
  return new;
end;
$$;

create trigger redes_perfiles_limite before insert on public.redes_perfiles
  for each row execute function privado.limitar_redes();
create trigger redes_equipos_limite before insert on public.redes_equipos
  for each row execute function privado.limitar_redes();

revoke execute on function privado.limitar_redes() from public, anon, authenticated, service_role;
