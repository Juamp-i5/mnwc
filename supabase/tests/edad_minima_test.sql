begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Edad mínima de 13 años (decidido con Carlos, 12 dic 2026): al crear el perfil
-- se confirma que se tienen y la base guarda cuándo. El 1 manda una fecha falsa;
-- el 2 confirma; el 3 ya tenía perfil antes de la regla; el 4 no confirma.

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0080-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'edad' || n || '@prueba.test' from generate_series(1, 4) n;
-- Como los perfiles creados antes de la regla.
insert into public.perfiles (id, nombre_usuario) values (pg_temp.u(3), 'prueba_edad3');

select pg_temp.como(4);
select throws_ok(
  format($$insert into public.perfiles (id, nombre_usuario) values (%L, 'prueba_edad4')$$,
    pg_temp.u(4)),
  '42501', null, 'Sin confirmar la edad mínima no se crea el perfil');
reset role;

select pg_temp.como(1);
select lives_ok(
  format($$insert into public.perfiles (id, nombre_usuario, edad_minima_confirmada_en)
    values (%L, 'prueba_edad1', '1970-01-01')$$, pg_temp.u(1)),
  'Confirma la edad al crear el perfil');
reset role;
select is((select edad_minima_confirmada_en from public.perfiles where id = pg_temp.u(1)),
  now(), 'La hora la pone la base, no el cliente');

select pg_temp.como(2);
select lives_ok(
  format($$insert into public.perfiles (id, nombre_usuario, edad_minima_confirmada_en)
    values (%L, 'prueba_edad2', '2099-01-01')$$, pg_temp.u(2)),
  'Tampoco con una fecha futura');
reset role;
select is((select edad_minima_confirmada_en from public.perfiles where id = pg_temp.u(2)),
  now(), 'Queda la hora en que lo confirmó');
select is((select edad_minima_confirmada_en from public.perfiles where id = pg_temp.u(3)),
  null, 'Un perfil de antes de la regla queda sin fecha');

-- El perfil anterior a la regla se sigue editando.
select pg_temp.como(3);
select lives_ok($$update public.perfiles set nombre_usuario = 'prueba_edad3b'
  where id = (select auth.uid())$$, 'Un perfil de antes se sigue editando');
select throws_ok($$update public.perfiles set edad_minima_confirmada_en = now()
  where id = (select auth.uid())$$, '42501', null, 'La confirmación no se cambia después');
reset role;

select * from finish();
rollback;
