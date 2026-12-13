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
update privado.cupos_riot set ventana_inicio = now(), usadas = 0 where motivo = 'actualizar_rango';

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
select ok(not has_table_privilege('authenticated', 'privado.cupos_riot', 'select'),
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

-- Si Riot falla, se devuelve el turno.
select lives_ok(format('select public.devolver_actualizacion_rango(%s, now())', pg_temp.cuenta(1)),
  'Devuelve el turno');
select is((select puuid from public.apartar_actualizacion_rango(pg_temp.u(1), pg_temp.cuenta(1))),
  'limites-1', 'Con el turno devuelto puede volver a pedirlo');
-- Devolver un turno viejo no borra uno más nuevo.
select lives_ok(format($$select public.devolver_actualizacion_rango(%s, now() - interval '1 minute')$$,
  pg_temp.cuenta(1)), 'Devolver otro turno no falla');
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(1), pg_temp.cuenta(1)), 'P0001',
  'Ya se actualizó hace poco. Puedes volver a pedirlo cada 10 minutos',
  'Pero no libera el turno vigente');

-- Pasados 10 minutos, toca otra vez.
reset role;
update public.cuentas_riot set rango_pedido_en = now() - interval '10 minutes'
where id = pg_temp.cuenta(1);
set local role service_role;
select lives_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(1), pg_temp.cuenta(1)), 'A los 10 minutos puede pedirlo otra vez');

-- ---------------------------------------------------------------------------
-- Cupo del sitio: 10 actualizaciones cada 2 minutos
-- ---------------------------------------------------------------------------

reset role;
select is((select usadas::int from privado.cupos_riot where motivo = 'actualizar_rango'),
  3, 'Cada turno apartado cuenta en el cupo del sitio');
update privado.cupos_riot set usadas = 10 where motivo = 'actualizar_rango';
update public.cuentas_riot set rango_pedido_en = null, rango_actualizado_en = now() - interval '1 hour'
where id in (pg_temp.cuenta(1), pg_temp.cuenta(2));

set local role service_role;
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(2)), 'P0001',
  'Muchos jugadores están actualizando su rango. Inténtalo en 2 minutos',
  'Con el cupo lleno nadie consulta a Riot');
reset role;
select is((select rango_pedido_en from public.cuentas_riot where id = pg_temp.cuenta(2)),
  null, 'Y no gasta el turno de la cuenta');

-- Una ventana nueva vacía el cupo.
update privado.cupos_riot set ventana_inicio = now() - interval '2 minutes' where motivo = 'actualizar_rango';
set local role service_role;
select lives_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(2), pg_temp.cuenta(2)), 'Pasados 2 minutos se puede otra vez');
reset role;
select is((select usadas::int from privado.cupos_riot where motivo = 'actualizar_rango'),
  1, 'La ventana nueva empieza a contar desde uno');

-- Un perfil anonimizado no actualiza.
update public.perfiles set anonimizado_en = now() where id = pg_temp.u(1);
set local role service_role;
select throws_ok(format('select * from public.apartar_actualizacion_rango(%L, %s)',
  pg_temp.u(1), pg_temp.cuenta(1)), 'P0001', null, 'Un perfil anonimizado no actualiza');
reset role;

select * from finish();
rollback;
