begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipo 1: propietario 11 y titular 2. El 5 no tiene equipo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0027-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.marcar(p_inicio interval, p_fin interval, p_estado text default 'disponible')
returns bigint language sql as $$
  select public.marcar_disponibilidad(date_trunc('hour', now()) + p_inicio,
    date_trunc('hour', now()) + p_fin, p_estado, 'Después de clases') $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'di' || n || '@prueba.test' from unnest(array[2, 5, 11]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_di' || n from unnest(array[2, 5, 11]) n;
select pg_temp.como(11);
select public.crear_equipo('Prueba di 1', 'prueba-di-1', 'titular', 'mid');
select public.invitar_jugador((select id from public.equipos where slug = 'prueba-di-1'),
  pg_temp.u(2), 'titular', 'top');
reset role;
select pg_temp.como(2);
select public.responder_invitacion(
  (select id from public.invitaciones_equipos where perfil_id = pg_temp.u(2)), true);
reset role;

-- ---------------------------------------------------------------------------
-- Marcar bloques
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select lives_ok($$select pg_temp.marcar('1 day', '1 day 3 hours')$$, 'Marca un bloque disponible');
select lives_ok($$select pg_temp.marcar('1 day 3 hours', '1 day 4 hours', 'quizas')$$,
  'Otro bloque justo después');
select throws_ok($$select pg_temp.marcar('1 day 2 hours', '1 day 5 hours', 'ocupado')$$, '23P01',
  null, 'Los bloques de un jugador no se enciman');
select throws_ok($$select pg_temp.marcar('2 days', '3 days 1 hour')$$, '23514', null,
  'Un bloque dura hasta 24 horas');
select throws_ok($$select pg_temp.marcar('2 days', '2 days 1 hour', 'tal vez')$$, '23514', null,
  'El estado es de la lista');
select throws_ok($$select pg_temp.marcar('-3 hours', '-1 hour')$$, 'P0001', 'Ese horario ya pasó',
  'No se marcan horarios que ya pasaron');
reset role;

select pg_temp.como(5);
select lives_ok($$select pg_temp.marcar('1 day', '1 day 3 hours', 'ocupado')$$,
  'Otro jugador marca el mismo horario');
reset role;

-- ---------------------------------------------------------------------------
-- Quién los ve
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select is((select count(*)::int from public.bloques_disponibilidad), 2,
  'Un compañero de equipo ve los bloques del titular');
reset role;
select pg_temp.como(5);
select is((select count(*)::int from public.bloques_disponibilidad), 1,
  'Quien no es compañero solo ve los suyos');
reset role;
select pg_temp.como();
select throws_ok($$select 1 from public.bloques_disponibilidad$$, '42501', null,
  'Anónimo no los lee');
reset role;

-- ---------------------------------------------------------------------------
-- Borrar
-- ---------------------------------------------------------------------------

select id as bloque from public.bloques_disponibilidad
where perfil_id = pg_temp.u(2) and estado = 'quizas' \gset
select pg_temp.como(11);
select throws_ok(format('select public.borrar_disponibilidad(%s)', :bloque), 'P0001',
  'El bloque no existe', 'Nadie borra los bloques de otro');
reset role;
select pg_temp.como(2);
select lives_ok(format('select public.borrar_disponibilidad(%s)', :bloque), 'El dueño lo borra');
select is((select count(*)::int from public.bloques_disponibilidad where perfil_id = pg_temp.u(2)),
  1, 'Queda el otro');
reset role;

-- Al salir del equipo, los demás dejan de ver sus bloques.
select pg_temp.como(2);
select public.salir_equipo((select id from public.equipos where slug = 'prueba-di-1'));
reset role;
select pg_temp.como(11);
select is_empty($$select 1 from public.bloques_disponibilidad$$,
  'Ya no ve los bloques de quien salió');
reset role;

-- Al eliminar la cuenta, sus bloques se borran.
set local role service_role;
select public.anonimizar_perfil(pg_temp.u(5));
reset role;
select is_empty(format('select 1 from public.bloques_disponibilidad where perfil_id = %L',
  pg_temp.u(5)), 'Sus bloques se borran');

select * from finish();
rollback;
