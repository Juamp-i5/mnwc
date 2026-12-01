begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Usuarios 1..3.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0014-' || lpad(n::text, 12, '0'))::uuid $$;

-- Cambia al rol de un usuario; sin número, a anónimo.
create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

-- Redes del usuario n como "red usuario", en orden.
create function pg_temp.redes(n int) returns setof text language sql as $$
  select red || ' ' || usuario from public.redes_perfiles
  where perfil_id = pg_temp.u(n) order by red $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'redes' || n || '@prueba.test' from generate_series(1, 3) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_redes' || n from generate_series(1, 3) n;

-- ---------------------------------------------------------------------------
-- Guardar
-- ---------------------------------------------------------------------------

select pg_temp.como(1);
select lives_ok($$select public.guardar_redes_perfil('{"twitch": "lobo_1", "x": "lobo.1"}')$$,
  'Guarda sus redes');
select results_eq('select pg_temp.redes(1)', $$values ('twitch lobo_1'), ('x lobo.1')$$,
  'Quedan las dos');

select lives_ok($$select public.guardar_redes_perfil('{"kick": "lobo", "x": "", "twitch": null}')$$,
  'Vuelve a guardar');
select results_eq('select pg_temp.redes(1)', $$values ('kick lobo')$$,
  'Reemplaza todas: las vacías se quitan');

select throws_ok($$select public.guardar_redes_perfil('{"facebook": "lobo"}')$$, '23514',
  null, 'Una red que no existe falla');
select throws_ok($$select public.guardar_redes_perfil('{"x": "https://x.com/lobo"}')$$, '23514',
  null, 'Un enlace en lugar del usuario falla');
select throws_ok($$select public.guardar_redes_perfil('["lobo"]')$$, '22023',
  null, 'Algo que no es un objeto falla');
select results_eq('select pg_temp.redes(1)', $$values ('kick lobo')$$,
  'Un error no borra lo guardado');

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok(format($$insert into public.redes_perfiles (perfil_id, red, usuario)
  values (%L, 'x', 'robado')$$, pg_temp.u(1)), '42501', null,
  'Nadie escribe directo en la tabla');
select throws_ok(format('delete from public.redes_perfiles where perfil_id = %L',
  pg_temp.u(1)), '42501', null, 'Ni borra directo');
select pg_temp.como(1);
select results_eq('select pg_temp.redes(1)', $$values ('kick lobo')$$,
  'Ni borra las de otro');

select pg_temp.como();
select results_eq('select pg_temp.redes(1)', $$values ('kick lobo')$$,
  'Anónimo lee las redes');
select throws_ok($$select public.guardar_redes_perfil('{"x": "anonimo"}')$$, '42501',
  null, 'Anónimo no guarda');

-- ---------------------------------------------------------------------------
-- Cuenta eliminada
-- ---------------------------------------------------------------------------

reset role;
set local role service_role;
select lives_ok('select public.anonimizar_perfil(pg_temp.u(1))', 'Anonimiza a 1');
reset role;
select is_empty('select pg_temp.redes(1)', 'Anonimizar borra sus redes');

select pg_temp.como(1);
select throws_ok($$select public.guardar_redes_perfil('{"x": "vuelvo"}')$$, 'P0001',
  null, 'Un perfil anonimizado no guarda redes');

select * from finish();
rollback;
