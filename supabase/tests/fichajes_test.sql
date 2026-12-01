begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipo 1 (propietario 11); jugadores 5 y 6 sin equipo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0024-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo() returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-fi-1' $$;

create function pg_temp.anunciar(p_roles text, p_servidores text, p_descripcion text)
returns void language sql as $$
  select public.publicar_anuncio_equipo(pg_temp.equipo(), p_roles::text[], p_servidores::text[],
    p_descripcion, '{es,en}', 10::smallint, 14::smallint) $$;

create function pg_temp.fichar(p_roles text, p_servidores text, p_disponibilidad text)
returns void language sql as $$
  select public.publicar_ficha(p_roles::text[], p_servidores::text[], p_disponibilidad::text[],
    'Main jungla, busco equipo serio') $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'fi' || n || '@prueba.test' from unnest(array[5, 6, 11]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_fi' || n from unnest(array[5, 6, 11]) n;
select pg_temp.como(11);
select public.crear_equipo('Prueba fi 1', 'prueba-fi-1', 'titular', 'mid');
reset role;

-- ---------------------------------------------------------------------------
-- Anuncio del equipo
-- ---------------------------------------------------------------------------

select pg_temp.como(5);
select throws_ok($$select pg_temp.anunciar('{top}', '{LAN}', 'Buscamos top')$$, '42501', null,
  'Quien no administra el equipo no anuncia');
reset role;

select pg_temp.como(11);
select lives_ok($$select pg_temp.anunciar('{top,coach}', '{LAN,NA}', 'Buscamos top y coach. https://discord.gg/ejemplo')$$,
  'El propietario publica el anuncio');
select lives_ok($$select pg_temp.anunciar('{jungla}', '{LAN}', 'Ahora buscamos jungla')$$,
  'Volver a publicar lo reemplaza');
select throws_ok($$select pg_temp.anunciar('{}', '{LAN}', 'Sin roles')$$, '23514', null,
  'Al menos un rol');
select throws_ok($$select pg_temp.anunciar('{tirador}', '{LAN}', 'Rol raro')$$, '23514', null,
  'Roles de la lista');
select throws_ok($$select pg_temp.anunciar('{top}', '{XX}', 'Servidor raro')$$, 'P0001',
  'Elige servidores de la lista', 'Servidores que existen');
reset role;
select is((select count(*)::int || ' ' || array_to_string(roles, ',') from public.anuncios_equipos
  where equipo_id = pg_temp.equipo() group by roles), '1 jungla', 'Un anuncio por equipo');

select pg_temp.como();
select is((select count(*)::int from public.anuncios_equipos where equipo_id = pg_temp.equipo()),
  1, 'Anónimo ve los anuncios');
reset role;

select pg_temp.como(11);
select lives_ok(format('select public.retirar_anuncio_equipo(%s)', pg_temp.equipo()),
  'Lo retira');
reset role;
select is_empty(format('select 1 from public.anuncios_equipos where equipo_id = %s', pg_temp.equipo()),
  'Ya no está');

-- ---------------------------------------------------------------------------
-- Ficha del jugador
-- ---------------------------------------------------------------------------

select pg_temp.como(5);
select lives_ok($$select pg_temp.fichar('{jungla,top}', '{LAN}', '{noche,fin_de_semana}')$$,
  'El jugador publica su ficha');
select throws_ok($$select pg_temp.fichar('{jungla,jungla}', '{LAN}', '{noche}')$$, 'P0001',
  'No repitas roles', 'Sin roles repetidos');
select throws_ok($$select pg_temp.fichar('{jungla}', '{LAN}', '{madrugada}')$$, '23514', null,
  'Disponibilidad de la lista');
reset role;
select is((select array_to_string(roles, ',') from public.fichas_jugadores where perfil_id = pg_temp.u(5)),
  'jungla,top', 'Los roles quedan en orden de prioridad');

-- Un equipo lo invita desde su ficha, con nota.
select pg_temp.como(11);
select lives_ok(format('select public.invitar_jugador(%s, %L, %L, %L, %L)', pg_temp.equipo(),
  pg_temp.u(5), 'titular', 'jungla', 'Vimos tu ficha, ¿te unes?'), 'El equipo lo invita con nota');
reset role;
select is((select nota from public.invitaciones_equipos where perfil_id = pg_temp.u(5)),
  'Vimos tu ficha, ¿te unes?', 'La nota queda en la invitación');
select pg_temp.como(5);
select is((select count(*)::int from public.invitaciones_equipos), 1, 'El jugador la ve');
reset role;

-- Al eliminar la cuenta, la ficha se borra.
set local role service_role;
select lives_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(5)), 'Anonimiza al 5');
reset role;
select is_empty(format('select 1 from public.fichas_jugadores where perfil_id = %L', pg_temp.u(5)),
  'Su ficha se borra');

select is_empty($$
  select r.r, p.p from (values ('anon'), ('authenticated')) r (r)
  cross join (values ('insert'), ('update'), ('delete')) p (p)
  where has_table_privilege(r.r, 'public.anuncios_equipos', p.p)
     or has_table_privilege(r.r, 'public.fichas_jugadores', p.p)
$$, 'Nadie escribe directo en las tablas');

select * from finish();
rollback;
