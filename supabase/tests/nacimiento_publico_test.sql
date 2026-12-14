begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- El 1 pone su fecha de nacimiento; el 2 intenta cambiar lo del 1. El 3 es admin.

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0032-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'nacimiento' || n || '@prueba.test' from generate_series(1, 3) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_nacimiento' || n from generate_series(1, 3) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(3), 'admin');

-- Quien cumple n años hoy, con el día de hoy en la zona del sitio.
create function pg_temp.cumple(n int) returns date language sql stable as
$$ select ((now() at time zone 'America/Mexico_City')::date - make_interval(years => n))::date $$;

select pg_temp.como(1);
select public.actualizar_datos_perfil(
  p_fecha_nacimiento => '2008-05-20', p_celular => '+525512345678');
reset role;

select pg_temp.como();
select is((select fecha_nacimiento_publica from public.perfiles where id = pg_temp.u(1)), null,
  'Por defecto la fecha de nacimiento no es pública');
reset role;

select pg_temp.como(1);
select public.actualizar_datos_perfil(
  p_fecha_nacimiento => '2008-05-20', p_celular => '+525512345678',
  p_mostrar_nacimiento => true);
select is((select fecha_nacimiento_publica from public.perfiles
  where id = pg_temp.u(1)), '2008-05-20'::date, 'El jugador la activa');
reset role;

select pg_temp.como();
select is((select fecha_nacimiento_publica from public.perfiles where id = pg_temp.u(1)), '2008-05-20'::date,
  'Activada, cualquiera la ve');
select throws_ok($$select celular from public.perfiles_privados$$, '42501', null,
  'El celular sigue sin verse');
reset role;

select pg_temp.como(2);
select is((select fecha_nacimiento_publica from public.perfiles where id = pg_temp.u(1)), '2008-05-20'::date,
  'Un usuario con sesión también la ve');
select is((select count(*) from public.perfiles_privados where perfil_id = pg_temp.u(1)),
  0::bigint, 'Pero no lee la fila privada del otro');
select is((select fecha_nacimiento_publica from public.perfiles where id = pg_temp.u(2)), null,
  'Sin fecha guardada no hay nada que mostrar');
reset role;

-- El celular lo ven el jugador y los admins.
select pg_temp.como(3);
select is(public.celular_de_perfil(pg_temp.u(1)), '+525512345678',
  'Un admin ve el celular del jugador');
select is((select count(*) from public.perfiles_privados where perfil_id = pg_temp.u(1)),
  0::bigint, 'Pero no lee la fila privada: la fecha de nacimiento no la ve');
reset role;
select pg_temp.como(1);
select is(public.celular_de_perfil(pg_temp.u(1)), '+525512345678', 'El jugador ve el suyo');
reset role;
select pg_temp.como(2);
select throws_ok(format('select public.celular_de_perfil(%L)', pg_temp.u(1)), '42501', null,
  'Otro jugador no lo ve');
reset role;
select ok(not has_function_privilege('anon', 'public.celular_de_perfil(uuid)', 'execute'),
  'Sin sesión no se pide');

-- Solo quien tiene 18 años o más puede mostrarla.
select pg_temp.como(2);
select throws_ok(format($$select public.actualizar_datos_perfil(
    p_fecha_nacimiento => %L, p_mostrar_nacimiento => true)$$, pg_temp.cumple(18) + 1),
  'P0001', 'Debes tener 18 años o más para mostrar tu fecha de nacimiento',
  'Un menor de 18 no la puede mostrar');
reset role;
select is((select fecha_nacimiento_publica from public.perfiles where id = pg_temp.u(2)), null,
  'La del menor sigue oculta');
select pg_temp.como(2);
select lives_ok(format($$select public.actualizar_datos_perfil(
    p_fecha_nacimiento => %L, p_mostrar_nacimiento => true)$$, pg_temp.cumple(18)),
  'Quien cumple 18 hoy sí');
select lives_ok(format($$select public.actualizar_datos_perfil(
    p_fecha_nacimiento => %L)$$, pg_temp.cumple(15)),
  'Un menor puede guardar su fecha sin mostrarla');
reset role;

select pg_temp.como(1);
select public.actualizar_datos_perfil(
  p_fecha_nacimiento => '2008-05-20', p_mostrar_nacimiento => false);
reset role;
select pg_temp.como();
select is((select fecha_nacimiento_publica from public.perfiles where id = pg_temp.u(1)), null, 'Al desactivarla se oculta otra vez');
reset role;

select pg_temp.como(1);
select throws_ok($$select public.actualizar_datos_perfil(p_mostrar_nacimiento => true)$$,
  'P0001', 'Pon tu fecha de nacimiento para mostrarla', 'No se activa sin fecha');
reset role;

-- Al borrar la cuenta también se va la copia pública.
select pg_temp.como(1);
select public.actualizar_datos_perfil(
  p_fecha_nacimiento => '2008-05-20', p_mostrar_nacimiento => true);
reset role;
select privado.anonimizar_perfil(pg_temp.u(1));
select is((select fecha_nacimiento_publica from public.perfiles where id = pg_temp.u(1)),
  null, 'Al borrar la cuenta se borra la fecha pública');

select * from finish();
rollback;
