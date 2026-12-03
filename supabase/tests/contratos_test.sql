begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- El 1 es propietario de dos equipos; del 2 al 5 son jugadores que ficha.

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0033-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(p_slug text) returns bigint language sql stable as
$$ select id from public.equipos where slug = p_slug $$;

-- Invita al jugador n con un contrato y lo acepta.
create function pg_temp.fichar(
  p_slug text, n int, p_hasta date default null, p_torneos smallint default null
) returns void language plpgsql as $$
declare
  v_invitacion bigint;
begin
  perform pg_temp.como(1);
  v_invitacion := public.invitar_jugador(
    pg_temp.equipo(p_slug), pg_temp.u(n), 'titular', 'top',
    p_contrato_hasta => p_hasta, p_contrato_torneos => p_torneos);
  perform pg_temp.como(n);
  perform public.responder_invitacion(v_invitacion, true);
  reset role;
end $$;

-- "motivo antes" del contrato del jugador n en el equipo.
create function pg_temp.salida(p_slug text, n int) returns text language sql stable as $$
  select concat_ws(' ', coalesce(c.motivo_salida, 'vigente'),
    case c.antes_de_tiempo when true then 'antes' when false then 'cumplido' end)
  from public.contratos_equipos c
  where c.equipo_id = pg_temp.equipo(p_slug) and c.perfil_id = pg_temp.u(n) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'contratos' || n || '@prueba.test' from generate_series(1, 5) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_contratos' || n from generate_series(1, 5) n;

select pg_temp.como(1);
select public.crear_equipo('Prueba contratos', 'prueba-contratos', 'staff', null);
select public.crear_equipo('Prueba contratos B', 'prueba-contratos-b', 'staff', null);

-- ---------------------------------------------------------------------------
-- Proponer
-- ---------------------------------------------------------------------------

select throws_ok(format(
  'select public.invitar_jugador(%s, %L, %L, %L, p_contrato_hasta => current_date, p_contrato_torneos => 2::smallint)',
  pg_temp.equipo('prueba-contratos'), pg_temp.u(2), 'titular', 'top'),
  '23514', null, 'Un contrato es por fecha o por torneos, no los dos');
select throws_ok(format(
  'select public.invitar_jugador(%s, %L, %L, %L, p_contrato_hasta => current_date)',
  pg_temp.equipo('prueba-contratos'), pg_temp.u(2), 'titular', 'top'),
  'P0001', 'El contrato debe terminar después de hoy', 'La fecha tiene que ser futura');
select throws_ok(format(
  'select public.invitar_jugador(%s, %L, %L, %L, p_contrato_torneos => 0::smallint)',
  pg_temp.equipo('prueba-contratos'), pg_temp.u(2), 'titular', 'top'),
  '23514', null, 'Al menos un torneo');
reset role;

-- ---------------------------------------------------------------------------
-- Aceptar y salir
-- ---------------------------------------------------------------------------

select pg_temp.fichar('prueba-contratos', 2, p_hasta => current_date + 30);
select is(pg_temp.salida('prueba-contratos', 2), 'vigente',
  'Al aceptar, el contrato empieza');

select pg_temp.como();
select is((select termina_el from public.contratos_equipos
  where perfil_id = pg_temp.u(2)), current_date + 30, 'El contrato es público');
reset role;

-- Cambiar de rol no lo termina, aunque cierre una fila y abra otra.
select pg_temp.como(1);
select public.cambiar_rol_jugador(pg_temp.equipo('prueba-contratos'), pg_temp.u(2), 'suplente', 'mid');
reset role;
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.salida('prueba-contratos', 2), 'vigente', 'Un cambio de rol no lo termina');

select pg_temp.como(2);
select public.salir_equipo(pg_temp.equipo('prueba-contratos'));
reset role;
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.salida('prueba-contratos', 2), 'salio antes',
  'Si sale antes de la fecha, queda registrado');

-- Por torneos: sin jugar los que prometió, salir es antes de tiempo.
select pg_temp.fichar('prueba-contratos', 3, p_torneos => 2::smallint);
select pg_temp.como();
select is((select torneos_jugados from public.contratos_con_torneos
  where perfil_id = pg_temp.u(3)), 0, 'Todavía no juega torneos con el equipo, y cualquiera lo ve');
reset role;
select pg_temp.como(1);
select public.retirar_jugador(pg_temp.equipo('prueba-contratos'), pg_temp.u(3));
reset role;
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.salida('prueba-contratos', 3), 'retirado antes',
  'Si el equipo lo retira, también queda, con otro motivo');

-- Ya vencido, salir no es antes de tiempo.
select pg_temp.fichar('prueba-contratos', 4, p_hasta => current_date + 5);
update public.contratos_equipos set inicia_en = now() - interval '20 days',
  termina_el = current_date - 1 where perfil_id = pg_temp.u(4);
select pg_temp.como(4);
select public.salir_equipo(pg_temp.equipo('prueba-contratos'));
reset role;
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.salida('prueba-contratos', 4), 'salio cumplido', 'Después de la fecha, cumplió');

-- Si el equipo se disuelve, el motivo es ese.
select pg_temp.fichar('prueba-contratos-b', 5, p_torneos => 3::smallint);
select pg_temp.como(1);
select public.disolver_equipo(pg_temp.equipo('prueba-contratos-b'));
reset role;
set constraints all immediate;
set constraints all deferred;
select is(pg_temp.salida('prueba-contratos-b', 5), 'disuelto antes',
  'Si el equipo se disuelve, se registra como disuelto');

-- Sin contrato no se crea nada.
select is((select count(*) from public.contratos_equipos where perfil_id = pg_temp.u(1)),
  0::bigint, 'Sin contrato propuesto no hay contrato');

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

select ok(not has_table_privilege('authenticated', 'public.contratos_equipos', 'insert'),
  'Nadie escribe directo en los contratos');
select ok(not has_table_privilege('authenticated', 'public.contratos_equipos', 'update'),
  'Ni los cambia');

select * from finish();
rollback;
