begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- El 1 es un jugador, el 2 un admin y el 3 otro jugador.

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0035-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'correo' || n || '@prueba.test' from generate_series(1, 3) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_correo' || n from generate_series(1, 3) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');

select pg_temp.como(1);
select is(public.correo_de_perfil(pg_temp.u(1)), 'correo1@prueba.test', 'El jugador ve su correo');
select throws_ok(format('select public.correo_de_perfil(%L)', pg_temp.u(3)),
  '42501', null, 'Pero no el de otro jugador');
reset role;

select pg_temp.como(2);
select is(public.correo_de_perfil(pg_temp.u(3)), 'correo3@prueba.test', 'Un admin lo ve, para soporte');
reset role;

select ok(not has_function_privilege('anon', 'public.correo_de_perfil(uuid)', 'execute'),
  'Sin sesión no se pide');

select * from finish();
rollback;
