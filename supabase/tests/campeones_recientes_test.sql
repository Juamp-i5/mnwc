begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0037-' || lpad(n::text, 12, '0'))::uuid $$;

insert into auth.users (id, email) values (pg_temp.u(1), 'campeones1@prueba.test');
insert into public.perfiles (id, nombre_usuario) values (pg_temp.u(1), 'prueba_campeones1');
insert into public.cuentas_riot (perfil_id, puuid, nombre_juego, etiqueta, region, rango_id,
  rango_actualizado_en, verificada_en, metodo_verificacion, creado_por)
values (pg_temp.u(1), 'campeones-1', 'Uno', 'LAN', 'LAN', 15, now(), now(), 'icono', pg_temp.u(1));

create temp table cuenta as select id from public.cuentas_riot where puuid = 'campeones-1';
grant select on cuenta to service_role;

select is((select campeones_recientes from public.cuentas_riot where puuid = 'campeones-1'),
  '[]'::jsonb, 'Sin leer todavía, no tiene campeones');

set local role service_role;
select lives_ok(format(
  'select public.actualizar_rango_riot(%s, 15::smallint, 40::smallint, 12, 8, %L::jsonb)',
  (select id from pg_temp.cuenta),
  '[{"champion": "Ahri", "games": 3, "wins": 2}]'),
  'El servidor guarda los campeones junto con el rango');
reset role;
select is((select campeones_recientes from public.cuentas_riot where puuid = 'campeones-1'),
  '[{"champion": "Ahri", "games": 3, "wins": 2}]'::jsonb, 'Quedan guardados');

set local role service_role;
select public.actualizar_rango_riot((select id from pg_temp.cuenta), 16::smallint, 1::smallint, 13, 8);
reset role;
select is((select campeones_recientes->0->>'champion' from public.cuentas_riot where puuid = 'campeones-1'),
  'Ahri', 'Si Riot no dio campeones, se quedan los de antes');

select throws_ok(format('update public.cuentas_riot set campeones_recientes = %L where puuid = %L',
  '{"no": "lista"}', 'campeones-1'), '23514', null, 'Solo una lista');

set local role anon;
select is((select campeones_recientes->0->>'champion' from public.cuentas_riot
  where nombre_juego = 'Uno' and etiqueta = 'LAN' and campeones_recientes <> '[]'::jsonb),
  'Ahri', 'Son públicos, como el rango');
reset role;

select * from finish();
rollback;
