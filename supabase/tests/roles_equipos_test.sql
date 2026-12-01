begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. El 1 crea el equipo (propietario). El 2 será manager, el 3
-- titular con la etiqueta de capitán y el 4 un titular sin cargo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0017-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo() returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-roles' $$;

-- "usuario tipo cargo capitán" de los miembros actuales, en orden.
create function pg_temp.roster() returns setof text language sql stable as $$
  select concat_ws(' ', right(p.nombre_usuario, 1), j.tipo, coalesce(j.cargo, '-'),
    case when j.es_capitan then 'capitan' end)
  from public.jugadores_equipos j join public.perfiles p on p.id = j.perfil_id
  where j.equipo_id = pg_temp.equipo() and j.salida_en is null order by p.nombre_usuario $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'roles' || n || '@prueba.test' from generate_series(1, 5) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_roles' || n from generate_series(1, 5) n;

select pg_temp.como(1);
select public.crear_equipo('Prueba roles', 'prueba-roles', 'titular', 'mid');
reset role;
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, creado_por)
select pg_temp.equipo(), pg_temp.u(n), 'titular', 'top', pg_temp.u(1) from generate_series(2, 4) n;

select results_eq('select pg_temp.roster()', $$values
  ('1 titular propietario capitan'), ('2 titular -'), ('3 titular -'), ('4 titular -')$$,
  'Quien crea el equipo es su propietario y su capitán');

-- ---------------------------------------------------------------------------
-- Cargos y etiqueta de capitán
-- ---------------------------------------------------------------------------

select pg_temp.como(4);
select throws_ok(format('select public.asignar_cargo(%s, %L, %L)', pg_temp.equipo(), pg_temp.u(4), 'manager'),
  '42501', null, 'Un jugador sin cargo no se hace manager');
reset role;

select pg_temp.como(1);
select lives_ok(format('select public.asignar_cargo(%s, %L, %L)', pg_temp.equipo(), pg_temp.u(2), 'manager'),
  'El propietario nombra a un manager');
select throws_ok(format('select public.asignar_cargo(%s, %L, %L)', pg_temp.equipo(), pg_temp.u(3), 'propietario'),
  '23514', null, 'La propiedad no se asigna: se pasa');
reset role;

select pg_temp.como(2);
select lives_ok(format('select public.nombrar_capitan(%s, %L)', pg_temp.equipo(), pg_temp.u(3)),
  'El manager pone la etiqueta de capitán');
select lives_ok(format('select public.asignar_cargo(%s, %L, %L)', pg_temp.equipo(), pg_temp.u(4), 'manager'),
  'Y nombra a otro manager');
select lives_ok(format('select public.asignar_cargo(%s, %L, null)', pg_temp.equipo(), pg_temp.u(4)),
  'Y se lo quita');
select lives_ok(format('select public.cambiar_rol_jugador(%s, %L, %L, %L)', pg_temp.equipo(), pg_temp.u(3), 'suplente', 'adc'),
  'Cambia el rol de un jugador');
reset role;

select results_eq('select pg_temp.roster()', $$values
  ('1 titular propietario'), ('2 titular manager'), ('3 suplente - capitan'), ('4 titular -')$$,
  'Cargo y capitán se conservan al cambiar de rol');

-- ---------------------------------------------------------------------------
-- Nadie toca al propietario
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok(format('select public.retirar_jugador(%s, %L)', pg_temp.equipo(), pg_temp.u(1)),
  'P0001', 'No se puede sacar al propietario', 'El manager no saca al propietario');
select throws_ok(format('select public.cambiar_rol_jugador(%s, %L, %L, %L)', pg_temp.equipo(), pg_temp.u(1), 'staff', null),
  'P0001', 'Solo el propietario cambia su propio rol', 'Ni le cambia el rol');
select throws_ok(format('select public.asignar_cargo(%s, %L, null)', pg_temp.equipo(), pg_temp.u(1)),
  'P0001', 'No se puede cambiar el cargo del propietario', 'Ni el cargo');
select throws_ok(format('select public.transferir_propiedad(%s, %L)', pg_temp.equipo(), pg_temp.u(2)),
  '42501', null, 'Ni se queda con la propiedad');
select throws_ok(format('select public.disolver_equipo(%s)', pg_temp.equipo()),
  '42501', null, 'Ni disuelve el equipo');
select lives_ok(format('select public.retirar_jugador(%s, %L)', pg_temp.equipo(), pg_temp.u(4)),
  'Sí saca a otro jugador');
reset role;

-- La etiqueta de capitán no da poderes, pero sí reportar resultados.
select pg_temp.como(3);
select throws_ok(format('select public.invitar_jugador(%s, %L, %L, %L)', pg_temp.equipo(), pg_temp.u(5), 'staff', null),
  '42501', null, 'El capitán sin cargo no invita');
select is((select count(*) from privado.equipos_que_reporto() e where e = pg_temp.equipo()), 1::bigint,
  'Pero reporta los partidos del equipo');
reset role;
select pg_temp.como(2);
select is((select count(*) from privado.equipos_que_reporto() e where e = pg_temp.equipo()), 1::bigint,
  'El manager también reporta');
select lives_ok(format('select public.invitar_jugador(%s, %L, %L, %L)', pg_temp.equipo(), pg_temp.u(5), 'staff', null),
  'Y invita');
reset role;

-- ---------------------------------------------------------------------------
-- El propietario
-- ---------------------------------------------------------------------------

select pg_temp.como(1);
select lives_ok(format('select public.cambiar_rol_jugador(%s, %L, %L, %L)', pg_temp.equipo(), pg_temp.u(1), 'staff', null),
  'El propietario cambia su propio rol: puede no jugar');
select throws_ok(format('select public.salir_equipo(%s)', pg_temp.equipo()),
  'P0001', 'Pasa la propiedad antes de salir', 'No sale sin pasar la propiedad');
select lives_ok(format('select public.transferir_propiedad(%s, %L)', pg_temp.equipo(), pg_temp.u(2)),
  'Pasa la propiedad al manager');
reset role;
select results_eq('select pg_temp.roster()', $$values
  ('1 staff -'), ('2 titular propietario'), ('3 suplente - capitan')$$,
  'El nuevo propietario deja de ser manager y el anterior queda sin cargo');

select pg_temp.como(1);
select throws_ok(format('select public.asignar_cargo(%s, %L, %L)', pg_temp.equipo(), pg_temp.u(1), 'manager'),
  '42501', null, 'El anterior ya no administra');
select lives_ok(format('select public.salir_equipo(%s)', pg_temp.equipo()), 'Y ahora sí sale');
reset role;

select pg_temp.como(2);
select throws_ok($$select public.anonimizar_perfil(pg_temp.u(2))$$, '42501', null,
  'Nadie se anonimiza desde la API');
reset role;
set local role service_role;
select throws_ok($$select public.anonimizar_perfil(pg_temp.u(2))$$, 'P0001',
  'Pasa la propiedad o disuelve tus equipos antes', 'Un propietario no se anonimiza');
reset role;

select pg_temp.como(2);
select lives_ok(format('select public.disolver_equipo(%s)', pg_temp.equipo()),
  'El propietario disuelve el equipo');
reset role;

-- ---------------------------------------------------------------------------
-- Cada equipo activo tiene exactamente un propietario
-- ---------------------------------------------------------------------------

select is_empty($$
  select e.id from public.equipos e
  where e.disuelto_en is null
    -- Las e2e crean equipos de relleno sin miembros; esos no cuentan.
    and exists (select 1 from public.jugadores_equipos j where j.equipo_id = e.id)
    and (select count(*) from public.jugadores_equipos j
         where j.equipo_id = e.id and j.cargo = 'propietario' and j.salida_en is null) <> 1
$$, 'Ningún equipo activo con miembros queda sin propietario o con dos');
-- Un equipo propio: no depende de los datos que dejen otras pruebas.
select pg_temp.como(4);
select public.crear_equipo('Prueba roles dos', 'prueba-roles-dos', 'titular', 'mid');
reset role;
select throws_ok(format(
  'insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, cargo, creado_por)
   select id, %L, %L, %L, %L from public.equipos where slug = %L',
  pg_temp.u(5), 'staff', 'propietario', pg_temp.u(5), 'prueba-roles-dos'), '23505', null,
  'La base impide un segundo propietario');

select * from finish();
rollback;
