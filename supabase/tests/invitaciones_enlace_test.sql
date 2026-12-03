begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. El 1 crea el equipo (propietario), el 2 es manager y el 3
-- titular sin cargo. Del 4 al 7 no están en el equipo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0031-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo() returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-enlace' $$;

-- El tipo y el rol actuales de un miembro, o nulo si no está.
create function pg_temp.miembro(n int) returns text language sql stable as $$
  select concat_ws(' ', j.tipo, coalesce(j.rol_juego, '-'))
  from public.jugadores_equipos j
  where j.equipo_id = pg_temp.equipo() and j.perfil_id = pg_temp.u(n) and j.salida_en is null $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'enlace' || n || '@prueba.test' from generate_series(1, 7) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_enlace' || n from generate_series(1, 7) n;

select pg_temp.como(1);
select public.crear_equipo('Prueba enlace', 'prueba-enlace', 'titular', 'mid');
reset role;
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, cargo, creado_por)
values (pg_temp.equipo(), pg_temp.u(2), 'staff', null, 'manager', pg_temp.u(1)),
       (pg_temp.equipo(), pg_temp.u(3), 'titular', 'top', null, pg_temp.u(1));

-- ---------------------------------------------------------------------------
-- Quién crea y ve el enlace
-- ---------------------------------------------------------------------------

select pg_temp.como(3);
select throws_ok(format('select public.crear_enlace_invitacion(%s)', pg_temp.equipo()),
  '42501', null, 'Un jugador sin cargo no crea el enlace');
reset role;

select pg_temp.como(1);
select lives_ok(format('select public.crear_enlace_invitacion(%s)', pg_temp.equipo()),
  'El propietario crea el enlace');
reset role;

select pg_temp.como(2);
create temp table codigos as
select public.crear_enlace_invitacion(pg_temp.equipo()) as codigo;
reset role;
select is((select count(*) from public.enlaces_invitacion_equipos
  where equipo_id = pg_temp.equipo() and desactivado_en is null), 1::bigint,
  'Un manager crea uno nuevo y el anterior se desactiva');

select pg_temp.como(2);
select is((select count(*) from public.enlaces_invitacion_equipos
  where equipo_id = pg_temp.equipo()), 2::bigint, 'El manager ve los enlaces de su equipo');
reset role;

select pg_temp.como(3);
select is((select count(*) from public.enlaces_invitacion_equipos), 0::bigint,
  'Un miembro sin cargo no ve el enlace');
reset role;

select pg_temp.como(4);
select is((select count(*) from public.enlaces_invitacion_equipos), 0::bigint,
  'Alguien de fuera no lee los enlaces');
select is((select nombre from public.ver_enlace_invitacion((select codigo from codigos))),
  'Prueba enlace', 'Con el código, ve a qué equipo entra');
select is_empty(
  $$select * from public.ver_enlace_invitacion('00000000000000000000000000000000')$$,
  'Un código inventado no muestra nada');
reset role;

select pg_temp.como();
select throws_ok($$select public.unirse_con_enlace('x')$$, '42501', null,
  'Sin sesión no se une');
reset role;

-- ---------------------------------------------------------------------------
-- Unirse: sin asignar, sin límite de usos
-- ---------------------------------------------------------------------------

-- El 5 tenía una invitación pendiente: al entrar por el enlace se cancela.
select pg_temp.como(1);
select public.invitar_jugador(pg_temp.equipo(), pg_temp.u(5), 'suplente', 'adc');
reset role;

select pg_temp.como(4);
select is(public.unirse_con_enlace((select codigo from codigos)), 'prueba-enlace',
  'Al unirse, recibe la dirección del equipo');
select throws_ok(format('select public.unirse_con_enlace(%L)', (select codigo from codigos)),
  'P0001', 'Ya estás en este equipo', 'No se une dos veces');
reset role;
select is(pg_temp.miembro(4), 'sin_asignar -', 'Entra sin asignar y sin rol');

select pg_temp.como(5);
select lives_ok(format('select public.unirse_con_enlace(%L)', (select codigo from codigos)),
  'El mismo enlace sirve para otro jugador');
reset role;
select is((select estado from public.invitaciones_equipos
  where equipo_id = pg_temp.equipo() and perfil_id = pg_temp.u(5)), 'cancelada',
  'Su invitación pendiente se cancela');

select pg_temp.como(4);
select is((select ya_es_miembro from public.ver_enlace_invitacion((select codigo from codigos))),
  true, 'Quien ya entró lo ve al abrir el enlace');
reset role;

-- ---------------------------------------------------------------------------
-- Asignar y desactivar
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select lives_ok(format('select public.cambiar_rol_jugador(%s, %L, %L, %L)',
  pg_temp.equipo(), pg_temp.u(4), 'titular', 'jungla'), 'Un manager lo asigna');
reset role;
select is(pg_temp.miembro(4), 'titular jungla', 'Ya cuenta como titular');

select pg_temp.como(3);
select throws_ok(format('select public.desactivar_enlace_invitacion(%s)', pg_temp.equipo()),
  '42501', null, 'Un jugador sin cargo no desactiva el enlace');
reset role;

select pg_temp.como(1);
select lives_ok(format('select public.desactivar_enlace_invitacion(%s)', pg_temp.equipo()),
  'El propietario desactiva el enlace');
reset role;

select pg_temp.como(6);
select is_empty(format('select * from public.ver_enlace_invitacion(%L)', (select codigo from codigos)),
  'Un enlace desactivado no muestra el equipo');
select throws_ok(format('select public.unirse_con_enlace(%L)', (select codigo from codigos)),
  'P0001', 'Este enlace ya no sirve', 'Ni deja entrar');
reset role;

-- Un equipo disuelto no acepta a nadie, aunque su enlace siguiera activo.
select pg_temp.como(1);
create temp table nuevo as select public.crear_enlace_invitacion(pg_temp.equipo()) as codigo;
reset role;
update public.equipos set disuelto_en = now() where id = pg_temp.equipo();
select pg_temp.como(7);
select is_empty(format('select * from public.ver_enlace_invitacion(%L)', (select codigo from nuevo)),
  'El enlace de un equipo disuelto no muestra nada');
select throws_ok(format('select public.unirse_con_enlace(%L)', (select codigo from nuevo)),
  'P0001', 'Este enlace ya no sirve', 'Ni deja entrar');
reset role;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

select ok(not has_function_privilege('anon', 'public.ver_enlace_invitacion(text)', 'execute'),
  'Anónimo no consulta enlaces');
select ok(not has_table_privilege('authenticated', 'public.enlaces_invitacion_equipos', 'insert'),
  'Nadie escribe directo en la tabla');

select * from finish();
rollback;
