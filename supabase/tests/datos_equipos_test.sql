begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos 1 y 2; el capitán del n es 10 n + 1 y el 12 es
-- titular del 1, sin capitanía.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0016-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-datos-' || n $$;

create function pg_temp.guardar(n int, p_tag text, p_enfoque text, p_redes text default '{}')
returns void language sql as $$
  select public.actualizar_datos_equipo(pg_temp.equipo(n), p_tag, p_enfoque, p_redes::jsonb) $$;

-- "tag enfoque red:usuario ..."
create function pg_temp.datos(n int) returns text language sql stable as $$
  select concat_ws(' ', coalesce(e.tag, '-'), e.enfoque,
    (select string_agg(r.red || ':' || r.usuario, ' ' order by r.red)
     from public.redes_equipos r where r.equipo_id = e.id))
  from public.equipos e where e.id = pg_temp.equipo(n) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'datos' || n || '@prueba.test' from unnest(array[11, 12, 21]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_datos' || n from unnest(array[11, 12, 21]) n;
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba datos ' || n, 'prueba-datos-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 2) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
values
  (pg_temp.equipo(1), pg_temp.u(11), 'titular', 'mid', true, 'propietario', pg_temp.u(11)),
  (pg_temp.equipo(1), pg_temp.u(12), 'titular', 'top', false, null, pg_temp.u(11)),
  (pg_temp.equipo(2), pg_temp.u(21), 'titular', 'mid', true, 'propietario', pg_temp.u(21));

select is(pg_temp.datos(1), '- competitivo', 'Un equipo empieza sin tag y competitivo');

-- ---------------------------------------------------------------------------
-- El capitán guarda
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select lives_ok($$select pg_temp.guardar(1, 'LOB', 'academia', '{"twitch": "lobos", "x": "lobos_lan"}')$$,
  'El capitán guarda tag, enfoque y redes');
select is(pg_temp.datos(1), 'LOB academia twitch:lobos x:lobos_lan', 'Quedan guardados');
select lives_ok($$select pg_temp.guardar(1, '', 'colegial', '{"x": ""}')$$,
  'Vuelve a guardar sin tag ni redes');
select is(pg_temp.datos(1), '- colegial', 'Un tag vacío se quita y las redes se reemplazan');

select throws_ok($$select pg_temp.guardar(1, 'lobo', 'competitivo')$$, '23514', null,
  'El tag va en mayúsculas');
select throws_ok($$select pg_temp.guardar(1, 'LOBOS', 'competitivo')$$, '23514', null,
  'Y tiene hasta 4 caracteres');
select throws_ok($$select pg_temp.guardar(1, 'L', 'competitivo')$$, '23514', null,
  'Y al menos 2');
select throws_ok($$select pg_temp.guardar(1, 'LOB', 'pro')$$, '23514', null,
  'Un enfoque que no existe falla');
select throws_ok($$select pg_temp.guardar(1, 'LOB', 'competitivo', '{"facebook": "x"}')$$, '23514', null,
  'Una red que no existe falla');
select throws_ok($$select pg_temp.guardar(1, 'LOB', 'competitivo', '["x"]')$$, '22023', null,
  'Las redes deben ser un objeto');
select is(pg_temp.datos(1), '- colegial', 'Un error no cambia nada');

select lives_ok($$select pg_temp.guardar(1, 'LOB', 'competitivo')$$, 'Toma el tag LOB');
reset role;
select pg_temp.como(21);
select throws_ok($$select pg_temp.guardar(2, 'LOB', 'competitivo')$$, '23505', null,
  'Otro equipo activo no repite el tag');
reset role;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

select pg_temp.como(12);
select throws_ok($$select pg_temp.guardar(1, 'ROB', 'competitivo')$$, '42501', null,
  'Un jugador que no es capitán no guarda');
reset role;
select pg_temp.como(21);
select throws_ok($$select pg_temp.guardar(1, 'ROB', 'competitivo')$$, '42501', null,
  'El capitán de otro equipo tampoco');
reset role;
select pg_temp.como();
select throws_ok($$select pg_temp.guardar(1, 'ROB', 'competitivo')$$, '42501', null,
  'Anónimo tampoco');
select is(pg_temp.datos(1), 'LOB competitivo', 'Anónimo lee los datos');
reset role;

select is_empty($$
  select r.r, p.p from (values ('anon'), ('authenticated')) r (r)
  cross join (values ('insert'), ('update'), ('delete')) p (p)
  where has_table_privilege(r.r, 'public.redes_equipos', p.p)
$$, 'Nadie escribe directo en redes_equipos');
select is_empty($$
  select r.r from (values ('anon'), ('authenticated')) r (r)
  where has_column_privilege(r.r, 'public.equipos', 'tag', 'update')
    or has_column_privilege(r.r, 'public.equipos', 'enfoque', 'update')
$$, 'Ni en el tag o el enfoque');

-- ---------------------------------------------------------------------------
-- Equipo disuelto
-- ---------------------------------------------------------------------------

update public.equipos set disuelto_en = now() where id = pg_temp.equipo(1);
select pg_temp.como(21);
select lives_ok($$select pg_temp.guardar(2, 'LOB', 'competitivo')$$,
  'El tag de un equipo disuelto queda libre');
reset role;
select pg_temp.como(11);
select throws_ok($$select pg_temp.guardar(1, 'NEW', 'competitivo')$$, 'P0001', null,
  'Un equipo disuelto no se edita');
reset role;

select * from finish();
rollback;
