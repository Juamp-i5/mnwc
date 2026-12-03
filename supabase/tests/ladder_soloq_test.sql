begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Cinco jugadores con cuenta en LAN y uno en NA; el 5 no está clasificado.

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0036-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'ladder' || n || '@prueba.test' from generate_series(1, 6) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_ladder' || n from generate_series(1, 6) n;

-- Oro II 80 LP, Oro II 20 LP, Challenger, Hierro IV y sin clasificar; en NA, Plata.
insert into public.cuentas_riot (perfil_id, puuid, nombre_juego, etiqueta, region, rango_id,
  puntos_liga, victorias, derrotas, rango_actualizado_en, verificada_en, metodo_verificacion, creado_por)
values
  (pg_temp.u(1), 'ladder-1', 'Uno', 'LAN', 'LAN', 15, 80, 10, 5, now(), now(), 'icono', pg_temp.u(1)),
  (pg_temp.u(2), 'ladder-2', 'Dos', 'LAN', 'LAN', 15, 20, 8, 8, now(), now(), 'icono', pg_temp.u(2)),
  (pg_temp.u(3), 'ladder-3', 'Tres', 'LAN', 'LAN', 31, 900, 200, 100, now(), now(), 'icono', pg_temp.u(3)),
  (pg_temp.u(4), 'ladder-4', 'Cuatro', 'LAN', 'LAN', 1, 0, 1, 9, now(), now(), 'icono', pg_temp.u(4)),
  (pg_temp.u(5), 'ladder-5', 'Cinco', 'LAN', 'LAN', null, null, null, null, now(), now(), 'icono', pg_temp.u(5)),
  (pg_temp.u(6), 'ladder-6', 'Seis', 'NA1', 'NA', 11, 50, 3, 3, now(), now(), 'icono', pg_temp.u(6));

-- El puuid es privado: los ids se leen antes de actuar como otro rol.
create temp table cuentas as
select puuid, id from public.cuentas_riot where puuid like 'ladder-%';
grant select on cuentas to authenticated, service_role;

select pg_temp.como();
-- La base puede tener otras cuentas: se compara el orden, no la posición exacta.
select results_eq($$
  select nombre_juego from public.ladder_soloq
  where region = 'LAN' and nombre_juego in ('Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco')
  order by posicion
$$, $$ values ('Tres'), ('Uno'), ('Dos'), ('Cuatro') $$,
  'Sin sesión se ve, de mayor a menor rango y por LP, sin los no clasificados');
select ok((select max(posicion) from public.ladder_soloq where nombre_juego = 'Uno')
  < (select max(posicion) from public.ladder_soloq where nombre_juego = 'Dos'),
  'Con el mismo rango, va primero quien tiene más LP');
select is((select posicion::int from public.ladder_soloq where nombre_juego = 'Seis'),
  (select count(*)::int + 1 from public.ladder_soloq
   where region = 'NA' and (rango_id > 11 or (rango_id = 11 and puntos_liga > 50))),
  'Cada servidor tiene su propia posición');
select is((select victorias from public.ladder_soloq where nombre_juego = 'Tres'), 200,
  'Con victorias y derrotas');
reset role;

select pg_temp.como(1);
select throws_ok(format('select public.actualizar_rango_riot(%s, 31::smallint, 1::smallint, 1, 1)',
  (select id from pg_temp.cuentas where puuid = 'ladder-1')),
  '42501', null, 'Un jugador no se pone el rango que quiera');
reset role;

set local role service_role;
select lives_ok(format('select public.actualizar_rango_riot(%s, 16::smallint, 3::smallint, 11, 5)',
  (select id from pg_temp.cuentas where puuid = 'ladder-2')),
  'El servidor guarda lo que leyó de Riot');
reset role;
select is((select concat_ws(' ', rango_id, puntos_liga, victorias, derrotas)
  from public.cuentas_riot where puuid = 'ladder-2'), '16 3 11 5', 'Con todos sus números');

select ok(not has_function_privilege('anon', 'public.actualizar_rango_riot(bigint, smallint, smallint, integer, integer, jsonb)', 'execute'),
  'Anónimo no actualiza rangos');

select * from finish();
rollback;
