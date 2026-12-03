begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0031-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

insert into auth.users (id, email) values (pg_temp.u(5), 'rf5@prueba.test');
insert into public.perfiles (id, nombre_usuario) values (pg_temp.u(5), 'prueba_rf5');

select pg_temp.como(5);
select lives_ok($$select public.guardar_redes_perfil(
  '{"bilibili": "12345678", "wechat": "lobo_cn", "chzzk": "abc123", "line": "lobo.jp"}')$$,
  'Acepta redes de Asia');
select is((select count(*)::int from public.redes_perfiles where perfil_id = pg_temp.u(5)), 4,
  'Se guardan las cuatro');
select lives_ok($$select public.guardar_redes_perfil(
  '{"twitch": "a", "youtube": "b", "kick": "c", "x": "d", "tiktok": "e", "instagram": "f",
    "bilibili": "g", "vk": "h"}')$$, 'Hasta 8 redes');
select throws_ok($$select public.guardar_redes_perfil(
  '{"twitch": "a", "youtube": "b", "kick": "c", "x": "d", "tiktok": "e", "instagram": "f",
    "bilibili": "g", "vk": "h", "trovo": "i"}')$$, 'P0001', 'Puedes mostrar hasta 8 redes',
  'Nueve redes no se guardan');
select is((select count(*)::int from public.redes_perfiles where perfil_id = pg_temp.u(5)), 8,
  'Si falla, se quedan las que tenía');
select throws_ok($$select public.guardar_redes_perfil('{"myspace": "lobo"}')$$, '23514', null,
  'Una red fuera del catálogo no se guarda');

select public.crear_equipo('Prueba rf 1', 'prueba-rf-1', 'titular', 'mid');
select throws_ok(format($$select public.actualizar_datos_equipo(%s, null, 'competitivo',
  '{"twitch": "a", "youtube": "b", "kick": "c", "x": "d", "tiktok": "e", "instagram": "f",
    "bilibili": "g", "vk": "h", "trovo": "i"}', '{LAN}')$$,
  (select id from public.equipos where slug = 'prueba-rf-1')), 'P0001',
  'Puedes mostrar hasta 8 redes', 'Un equipo tampoco pasa de 8');
reset role;

select * from finish();
rollback;
