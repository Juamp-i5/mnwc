begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Eliminación directa con 4 equipos: 1 contra 4 y 2 contra 3.
-- El 2 es admin; el propietario del equipo n es 10 n + 1.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0022-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-ci-' || n $$;

create function pg_temp.torneo() returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-ci' $$;

create function pg_temp.part(n int) returns bigint language sql stable security definer as $$
  select pe.id from public.participantes_etapa pe
  join public.inscripciones i on i.id = pe.inscripcion_id
  where i.torneo_id = pg_temp.torneo() and i.equipo_id = pg_temp.equipo(n) $$;

-- El partido entre los equipos x e y.
create function pg_temp.partido(x int, y int) returns bigint language sql stable security definer as $$
  select id from public.partidos
  where torneo_id = pg_temp.torneo()
    and pg_temp.part(x) in (participante_a_id, participante_b_id)
    and pg_temp.part(y) in (participante_a_id, participante_b_id) $$;

create function pg_temp.estado(x int, y int) returns text language sql stable security definer as $$
  select concat_ws(' ', estado, motivo_revision,
    case when ganador_id = pg_temp.part(x) then 'gana-' || x
         when ganador_id = pg_temp.part(y) then 'gana-' || y end,
    case when por_ausencia then 'ausencia' end)
  from public.partidos where id = pg_temp.partido(x, y) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'ci' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41, 99]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_ci' || n from unnest(array[2, 11, 21, 31, 41, 99]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba ci ' || n, 'prueba-ci-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario',
  pg_temp.u(n * 10 + 1)
from generate_series(1, 4) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
values ('Copa ci', 'prueba-ci', 'eliminacion_directa', 'fijo', now() - interval '3 days',
  now() - interval '2 hours', now() - interval '1 hour', 8, 4, 0, 'fija', 0,
  'publicado', now(), pg_temp.u(2));
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
values (pg_temp.torneo(), 1, 10000, pg_temp.u(2));
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(), pg_temp.equipo(n), pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;

select pg_temp.como(2);
select public.iniciar_torneo(pg_temp.torneo(), jsonb_build_object(
  'mejor_de', 1, 'mejor_de_final', 1,
  'participantes', (select jsonb_agg(jsonb_build_object('inscripcion_id', i.id, 'semilla', n))
    from generate_series(1, 4) n
    join public.inscripciones i on i.torneo_id = pg_temp.torneo() and i.equipo_id = pg_temp.equipo(n)),
  'partidos', $j$[
    {"clave": 1, "ronda": 1, "posicion": 1, "a": 1, "b": 4, "ganador": 3, "lado_ganador": "a"},
    {"clave": 2, "ronda": 1, "posicion": 2, "a": 2, "b": 3, "ganador": 3, "lado_ganador": "b"},
    {"clave": 3, "ronda": 2, "posicion": 1}
  ]$j$::jsonb));
reset role;

-- ---------------------------------------------------------------------------
-- Hacer check-in
-- ---------------------------------------------------------------------------

select pg_temp.como(99);
select throws_ok(format('select public.hacer_checkin(%s)', pg_temp.partido(1, 4)), '42501', null,
  'Quien no juega el partido no hace check-in');
reset role;

select pg_temp.como(11);
select lives_ok(format('select public.hacer_checkin(%s)', pg_temp.partido(1, 4)),
  'El equipo 1 hace check-in');
select lives_ok(format('select public.hacer_checkin(%s)', pg_temp.partido(1, 4)),
  'Hacerlo dos veces no falla');
reset role;
select is((select count(*)::int from public.checkins_partido where partido_id = pg_temp.partido(1, 4)),
  1, 'Queda un check-in');

-- Reportar también cuenta como check-in.
select pg_temp.como(21);
select public.reportar_resultado(pg_temp.partido(2, 3), pg_temp.part(2), 1::smallint, 0::smallint);
reset role;
select is((select count(*)::int from public.checkins_partido where partido_id = pg_temp.partido(2, 3)),
  1, 'Quien reporta hizo check-in');

-- Antes de que abra no se puede.
update public.partidos set programado_en = now() + interval '2 hours'
where id = pg_temp.partido(2, 3);
select pg_temp.como(31);
select throws_ok(format('select public.hacer_checkin(%s)', pg_temp.partido(2, 3)), 'P0001',
  'El check-in abre 30 minutos antes del partido', 'No abre hasta 30 minutos antes');
reset role;
update public.partidos set programado_en = null where id = pg_temp.partido(2, 3);

-- ---------------------------------------------------------------------------
-- Al cerrar el check-in
-- ---------------------------------------------------------------------------

select lives_ok('select privado.cerrar_checkins()', 'La tarea corre antes del cierre');
select is(pg_temp.estado(1, 4), 'listo', 'Antes del cierre no cambia nada');

-- Pasa el tiempo: cierra el check-in de los dos partidos. El 1 contra 4 tenía hora;
-- el 2 contra 3, no.
update public.partidos set listo_en = now() - interval '20 minutes'
where torneo_id = pg_temp.torneo() and estado = 'listo';
update public.partidos set programado_en = now() - interval '20 minutes'
where id = pg_temp.partido(1, 4);
update public.torneos set inicio_en = now() - interval '2 hours' where id = pg_temp.torneo();

select pg_temp.como(41);
select throws_ok(format('select public.hacer_checkin(%s)', pg_temp.partido(1, 4)), 'P0001',
  'El check-in ya cerró', 'Tarde ya no se hace');
reset role;

select lives_ok('select privado.cerrar_checkins()', 'La tarea corre al cierre');
select is(pg_temp.estado(1, 4), 'confirmado gana-1 ausencia',
  'Con hora y sin check-in del 4, gana el 1 por ausencia');
select is(pg_temp.estado(2, 3), 'en_revision checkin_sin_hora',
  'Sin hora, aunque el 2 hizo check-in, lo decide un admin');
select is((select count(*)::int from privado.auditoria
  where accion = 'checkin_ausencia' and registro_id = pg_temp.partido(2, 3)::text), 0,
  'Sin hora no hay W.O. en la auditoría');

-- El admin lo resuelve y el ganador pasa a la final.
select privado.confirmar_partido(pg_temp.partido(2, 3), pg_temp.part(2), 1::smallint,
  0::smallint, false, pg_temp.u(2));
select is((select count(*)::int from public.partidos where torneo_id = pg_temp.torneo()
  and ronda = 2 and participante_a_id is not null and participante_b_id is not null), 1,
  'Los ganadores pasan a la final');
select is((select count(*)::int from privado.auditoria
  where accion = 'checkin_ausencia' and registro_id = pg_temp.partido(1, 4)::text), 1,
  'Queda en la auditoría');

-- Sin check-in de nadie, lo decide un admin.
update public.partidos set listo_en = now() - interval '20 minutes'
where torneo_id = pg_temp.torneo() and ronda = 2;
select privado.cerrar_checkins();
select is((select estado || ' ' || motivo_revision from public.partidos
  where torneo_id = pg_temp.torneo() and ronda = 2), 'en_revision sin_checkin',
  'Si nadie hace check-in, pasa a revisión');

select pg_temp.como();
select ok((select count(*) from public.checkins_partido
  where partido_id = pg_temp.partido(1, 4)) = 1, 'Anónimo ve los check-ins');
reset role;

select * from finish();
rollback;
