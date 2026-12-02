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

select is((select partidas_recientes from public.cuentas_riot where puuid = 'campeones-1'),
  '{}'::jsonb, 'Sin leer todavía, no tiene partidas');

set local role service_role;
select lives_ok(format(
  'select public.actualizar_rango_riot(%s, 15::smallint, 40::smallint, 12, 8, %L::jsonb)',
  (select id from pg_temp.cuenta),
  '{"games": 3, "champions": [{"champion": "Ahri", "games": 3, "wins": 2}], "kda": {"kills": 5, "deaths": 2, "assists": 7}, "streak": 2}'),
  'El servidor guarda las partidas recientes junto con el rango');
reset role;
select is((select partidas_recientes->'kda'->>'kills' from public.cuentas_riot where puuid = 'campeones-1'),
  '5', 'Quedan guardadas');

set local role service_role;
select public.actualizar_rango_riot((select id from pg_temp.cuenta), 16::smallint, 1::smallint, 13, 8);
reset role;
select is((select partidas_recientes->'champions'->0->>'champion' from public.cuentas_riot where puuid = 'campeones-1'),
  'Ahri', 'Si Riot no dio partidas, se quedan las de antes');

select throws_ok(format('update public.cuentas_riot set partidas_recientes = %L where puuid = %L',
  '["no es un objeto"]', 'campeones-1'), '23514', null, 'Solo un objeto');

set local role anon;
select is((select partidas_recientes->'champions'->0->>'champion' from public.cuentas_riot
  where nombre_juego = 'Uno' and etiqueta = 'LAN' and partidas_recientes <> '{}'::jsonb),
  'Ahri', 'Son públicas, como el rango');
reset role;

select * from finish();
rollback;
