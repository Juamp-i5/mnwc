begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- «Actualizar rango»: un turno cada 10 minutos por cuenta, apartado en la base
-- antes de llamar a Riot, y un cupo para todo el sitio. El 1 y el 2 tienen
-- cuenta; la del 2 se acaba de vincular.

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0079-' || lpad(n::text, 12, '0'))::uuid $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'limites' || n || '@prueba.test' from generate_series(1, 2) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_limites' || n from generate_series(1, 2) n;
insert into public.cuentas_riot (perfil_id, puuid, nombre_juego, etiqueta, region, rango_id,
  rango_actualizado_en, verificada_en, metodo_verificacion, creado_por)
values
  (pg_temp.u(1), 'limites-1', 'Uno', 'LAN', 'LAN', 15, now() - interval '1 hour', now(), 'icono', pg_temp.u(1)),
  (pg_temp.u(2), 'limites-2', 'Dos', 'LAN', 'LAN', 15, now(), now(), 'icono', pg_temp.u(2));

create temp table cuentas as
select perfil_id, id from public.cuentas_riot where puuid like 'limites-%';
grant select on cuentas to service_role;

create function pg_temp.cuenta(n int) returns bigint language sql stable as
$$ select id from cuentas where perfil_id = pg_temp.u(n) $$;

-- El cupo del sitio empieza vacío.
delete from privado.reservas_riot;

-- Llena el cupo con n reservas hechas hace los segundos dados.
create function pg_temp.reservar(n int, hace_segundos int) returns void language sql as $$
  insert into privado.reservas_riot (motivo, reservado_en)
  select 'actualizar_rango', clock_timestamp() - make_interval(secs => hace_segundos)
  from generate_series(1, n)
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

select is_empty($$
  select r.r, f.f from (values ('anon'), ('authenticated')) r (r)
  cross join (values
    ('public.apartar_actualizacion_rango(uuid, bigint)'),
    ('public.devolver_actualizacion_rango(bigint, timestamptz)')) f (f)
  where has_function_privilege(r.r, f.f, 'execute')
$$, 'Solo el servidor aparta y devuelve turnos');
select ok(not has_table_privilege('authenticated', 'privado.reservas_riot', 'select'),
  'Nadie lee el cupo del sitio');
select ok(not has_column_privilege('anon', 'public.cuentas_riot', 'rango_pedido_en', 'select')
  and not has_column_privilege('authenticated', 'public.cuentas_riot', 'rango_pedido_en', 'select'),
  'El turno no es público');

-- ---------------------------------------------------------------------------
-- Turno por cuenta
-- ---------------------------------------------------------------------------

set local role service_role;

select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(1)), 'P0001', 'La cuenta no es válida',
  'No se aparta el turno de una cuenta ajena');

select is((select puuid || ' ' || region from public.apartar_actualizacion_rango(pg_temp.u(1), pg_temp.cuenta(1))),
  'limites-1 LAN', 'Aparta el turno y devuelve lo que Riot necesita');
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(1), pg_temp.cuenta(1)), 'P0001',
  'Ya se actualizó hace poco. Puedes volver a pedirlo cada 10 minutos',
  'Un segundo clic no consulta otra vez a Riot');

select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(2)), 'P0001',
  'Ya se actualizó hace poco. Puedes volver a pedirlo cada 10 minutos',
  'Recién vinculada, espera los 10 minutos');

-- Si Riot falla (salvo 429), se devuelve el turno con una espera corta: cada
-- cuenta usa como mucho un lugar del cupo por minuto.
select lives_ok(format('select public.devolver_actualizacion_rango(%s, now())', pg_temp.cuenta(1)),
  'Devuelve el turno');
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(1), pg_temp.cuenta(1)), 'P0001',
  'Ya se actualizó hace poco. Puedes volver a pedirlo cada 10 minutos',
  'Con el turno devuelto no puede pedirlo enseguida');
reset role;
update public.cuentas_riot set rango_pedido_en = rango_pedido_en - interval '1 minute'
where id = pg_temp.cuenta(1);
set local role service_role;
select is((select puuid from public.apartar_actualizacion_rango(pg_temp.u(1), pg_temp.cuenta(1))),
  'limites-1', 'Al minuto puede volver a pedirlo');
-- Devolver un turno viejo no toca uno más nuevo.
select lives_ok(format($$select public.devolver_actualizacion_rango(%s, now() - interval '1 minute')$$,
  pg_temp.cuenta(1)), 'Devolver otro turno no falla');
reset role;
select is((select rango_pedido_en from public.cuentas_riot where id = pg_temp.cuenta(1)),
  now(), 'Pero no cambia el turno vigente');
set local role service_role;

-- Pasados 10 minutos, toca otra vez. (Las reservas se corren un segundo para
-- no chocar con el espaciado, que se prueba abajo.)
reset role;
update public.cuentas_riot set rango_pedido_en = now() - interval '10 minutes'
where id = pg_temp.cuenta(1);
update privado.reservas_riot set reservado_en = reservado_en - interval '1 second';
set local role service_role;
select lives_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(1), pg_temp.cuenta(1)), 'A los 10 minutos puede pedirlo otra vez');

-- ---------------------------------------------------------------------------
-- Cupo del sitio: 10 actualizaciones en cualquier lapso de 2 minutos
-- ---------------------------------------------------------------------------

reset role;
select is((select count(*)::int from privado.reservas_riot where motivo = 'actualizar_rango'),
  3, 'Cada turno apartado cuenta en el cupo del sitio');

create function pg_temp.libera_turnos() returns void language sql as $$
  update public.cuentas_riot set rango_pedido_en = null, rango_actualizado_en = now() - interval '1 hour'
  where id in (pg_temp.cuenta(1), pg_temp.cuenta(2))
$$;

-- 10 reservas en los últimos 2 minutos llenan el cupo.
delete from privado.reservas_riot;
select pg_temp.reservar(10, 100);
select pg_temp.libera_turnos();
set local role service_role;
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(2)), 'P0001',
  'Muchos jugadores están actualizando su rango. Inténtalo en 2 minutos',
  'Con el cupo lleno nadie consulta a Riot');
reset role;
select is((select rango_pedido_en from public.cuentas_riot where id = pg_temp.cuenta(2)),
  null, 'Y no gasta el turno de la cuenta');

-- El caso de la revisión: 5 al final de un lapso y 5 al empezar el siguiente.
-- Con ventanas fijas cabían 20 en segundos; aquí cuentan juntas.
delete from privado.reservas_riot;
select pg_temp.reservar(5, 115);
select pg_temp.reservar(5, 5);
set local role service_role;
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(2)), 'P0001',
  'Muchos jugadores están actualizando su rango. Inténtalo en 2 minutos',
  'No caben más de 10 en ningún lapso de 2 minutos');

-- Las reservas de hace más de 2 minutos ya no cuentan, y se borran.
reset role;
delete from privado.reservas_riot;
select pg_temp.reservar(9, 5);
select pg_temp.reservar(10, 121);
set local role service_role;
select lives_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(2)), 'Las viejas dejan lugar');
reset role;
select is((select count(*)::int from privado.reservas_riot where motivo = 'actualizar_rango'),
  10, 'Solo quedan las de los últimos 2 minutos');

-- ---------------------------------------------------------------------------
-- Espaciado: 2 por segundo, porque la clave también tiene un límite de 20
-- consultas por segundo y cada actualización hace unas 7.
-- ---------------------------------------------------------------------------

delete from privado.reservas_riot;
select pg_temp.reservar(2, 0);
select pg_temp.libera_turnos();
set local role service_role;
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(2)), 'P0001',
  'Muchos jugadores están actualizando su rango. Inténtalo en unos segundos',
  'No caben 3 en el mismo segundo');
reset role;
select is((select rango_pedido_en from public.cuentas_riot where id = pg_temp.cuenta(2)),
  null, 'Y no gasta el turno de la cuenta');

delete from privado.reservas_riot;
select pg_temp.reservar(2, 1);
set local role service_role;
select lives_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(2)), 'Al segundo siguiente hay lugar');
reset role;

-- Un perfil anonimizado no actualiza.
update public.perfiles set anonimizado_en = now() where id = pg_temp.u(1);
set local role service_role;
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(1), pg_temp.cuenta(1)), 'P0001', null, 'Un perfil anonimizado no actualiza');
reset role;

select * from finish();
rollback;
