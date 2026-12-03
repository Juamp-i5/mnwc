begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- El 1 crea el equipo; el 2 es manager, el 3 jugador sin cargo y el 4 de fuera.

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0034-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo() returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-nombre' $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'nombre' || n || '@prueba.test' from generate_series(1, 4) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_nombre' || n from generate_series(1, 4) n;

select pg_temp.como(1);
select public.crear_equipo('Prueba nombre', 'prueba-nombre', 'titular', 'mid');
select public.crear_equipo('Ocupado', 'ocupado', 'titular', 'mid');
reset role;
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, cargo, creado_por)
values (pg_temp.equipo(), pg_temp.u(2), 'staff', null, 'manager', pg_temp.u(1)),
       (pg_temp.equipo(), pg_temp.u(3), 'titular', 'top', null, pg_temp.u(1));

select pg_temp.como(3);
select throws_ok(format('select public.cambiar_nombre_equipo(%s, %L)', pg_temp.equipo(), 'Robado'),
  '42501', null, 'Un jugador sin cargo no lo renombra');
reset role;

select pg_temp.como(4);
select throws_ok(format('select public.cambiar_nombre_equipo(%s, %L)', pg_temp.equipo(), 'Robado'),
  '42501', null, 'Alguien de fuera tampoco');
reset role;

select pg_temp.como(2);
select lives_ok(format('select public.cambiar_nombre_equipo(%s, %L)', pg_temp.equipo(), '  Lobos del Norte  '),
  'Un manager lo renombra');
reset role;
select is((select nombre from public.equipos where id = pg_temp.equipo()), 'Lobos del Norte',
  'Sin espacios de más');
select is((select slug from public.equipos where id = pg_temp.equipo()), 'prueba-nombre',
  'La dirección no cambia');

select pg_temp.como(1);
select throws_ok(format('select public.cambiar_nombre_equipo(%s, %L)', pg_temp.equipo(), 'OCUPADO'),
  '23505', null, 'No repite el nombre de otro equipo activo');
select throws_ok(format('select public.cambiar_nombre_equipo(%s, %L)', pg_temp.equipo(), 'ab'),
  '23514', null, 'Respeta el largo del nombre');
reset role;

select pg_temp.como();
select throws_ok(format('select public.cambiar_nombre_equipo(%s, %L)', pg_temp.equipo(), 'Anónimo'),
  '42501', null, 'Sin sesión no');
reset role;

select * from finish();
rollback;
