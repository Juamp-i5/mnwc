begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos 1..6 inscritos en "copa" (grupos de 3, pasan 2,
-- BO1); el capitán del equipo n es el usuario 10 n + 1 y su semilla es n.
-- El 2 es admin.
--
-- Reparto en serpiente: A = 1, 4, 5 · B = 2, 3, 6.
--   A: ronda 1 4-5, ronda 2 1-5, ronda 3 1-4
--   B: ronda 1 3-6, ronda 2 2-6, ronda 3 2-3
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0008-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-grupo-' || n $$;

create function pg_temp.torneo() returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-grupos-copa' $$;

create function pg_temp.inscripcion(n int) returns bigint
language sql stable security definer as $$
  select id from public.inscripciones
  where torneo_id = pg_temp.torneo() and equipo_id = pg_temp.equipo(n) $$;

create function pg_temp.etapa(p_numero int) returns bigint
language sql stable security definer as $$
  select id from public.etapas where torneo_id = pg_temp.torneo() and numero = p_numero $$;

create function pg_temp.part(n int, p_numero int default 1) returns bigint
language sql stable security definer as $$
  select id from public.participantes_etapa
  where etapa_id = pg_temp.etapa(p_numero) and inscripcion_id = pg_temp.inscripcion(n) $$;

-- El partido entre los equipos x y y en la etapa.
create function pg_temp.p(x int, y int, p_numero int default 1) returns bigint
language sql stable security definer as $$
  select id from public.partidos
  where etapa_id = pg_temp.etapa(p_numero)
    and pg_temp.part(x, p_numero) in (participante_a_id, participante_b_id)
    and pg_temp.part(y, p_numero) in (participante_a_id, participante_b_id) $$;

-- Los dos capitanes reportan que ganó p_ganador sin perder juegos.
create function pg_temp.jugar(x int, y int, p_ganador int, p_numero int default 1)
returns void language plpgsql as $$
declare
  v_partido public.partidos;
  v_mayoria smallint;
  v_capitan int;
begin
  select * into v_partido from public.partidos where id = pg_temp.p(x, y, p_numero);
  v_mayoria := v_partido.mejor_de / 2 + 1;
  foreach v_capitan in array array[x * 10 + 1, y * 10 + 1] loop
    perform pg_temp.como(v_capitan);
    perform public.reportar_resultado(v_partido.id, pg_temp.part(p_ganador, p_numero),
      case when v_partido.participante_a_id = pg_temp.part(p_ganador, p_numero)
        then v_mayoria else 0 end::smallint,
      case when v_partido.participante_a_id = pg_temp.part(p_ganador, p_numero)
        then 0 else v_mayoria end::smallint, false);
    reset role;
  end loop;
end $$;

-- p_datos de iniciar, con la serpiente de arriba.
create function pg_temp.grupos(p_cambios jsonb default '{}') returns jsonb
language sql stable security definer as $$
  select jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 1, 'grupos', 2,
    'participantes', (
      select jsonb_agg(jsonb_build_object('inscripcion_id', pg_temp.inscripcion(n),
        'semilla', n, 'grupo', g))
      from (values (1, 1), (2, 2), (3, 2), (4, 1), (5, 1), (6, 2)) x (n, g)),
    'partidos', $j$[
      {"clave": 1, "grupo": 1, "ronda": 1, "posicion": 1, "a": 4, "b": 5},
      {"clave": 2, "grupo": 2, "ronda": 1, "posicion": 1, "a": 3, "b": 6},
      {"clave": 3, "grupo": 1, "ronda": 2, "posicion": 1, "a": 1, "b": 5},
      {"clave": 4, "grupo": 2, "ronda": 2, "posicion": 1, "a": 2, "b": 6},
      {"clave": 5, "grupo": 1, "ronda": 3, "posicion": 1, "a": 1, "b": 4},
      {"clave": 6, "grupo": 2, "ronda": 3, "posicion": 1, "a": 2, "b": 3}
    ]$j$::jsonb) || p_cambios $$;

-- Llave de 4 con los equipos en ese orden de semilla.
create function pg_temp.playoff(p_equipos int[]) returns jsonb
language sql stable security definer as $$
  select jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 3,
    'participantes', (
      select jsonb_agg(jsonb_build_object('inscripcion_id', pg_temp.inscripcion(n), 'semilla', i))
      from unnest(p_equipos) with ordinality x (n, i)),
    'partidos', $j$[
      {"clave": 1, "ronda": 1, "posicion": 1, "a": 1, "b": 4, "ganador": 3, "lado_ganador": "a"},
      {"clave": 2, "ronda": 1, "posicion": 2, "a": 2, "b": 3, "ganador": 3, "lado_ganador": "b"},
      {"clave": 3, "ronda": 2, "posicion": 1, "a": null, "b": null, "ganador": null, "lado_ganador": null}
    ]$j$::jsonb) $$;

create function pg_temp.cerrar(p_equipos int[]) returns void language sql as
$$ select public.cerrar_etapa(pg_temp.etapa(1), pg_temp.playoff(p_equipos)) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'grp' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41, 51, 61]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_grp' || n from unnest(array[2, 11, 21, 31, 41, 51, 61]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');

insert into public.equipos (nombre, slug, creado_por)
select 'Prueba grupo ' || n, 'prueba-grupo-' || n, pg_temp.u(n * 10 + 1)
from generate_series(1, 6) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario', pg_temp.u(n * 10 + 1)
from generate_series(1, 6) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, equipos_por_grupo,
  clasifican_por_grupo, creado_por)
values ('Copa', 'prueba-grupos-copa', 'grupos', 'fijo', now() - interval '3 days',
  now() - interval '2 hours', now() - interval '1 hour', 8, 4, 0, 'fija', 0,
  'publicado', now(), 3, 2, pg_temp.u(2));
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
values (pg_temp.torneo(), 1, 10000, pg_temp.u(2));
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(), pg_temp.equipo(n), pg_temp.u(n * 10 + 1) from generate_series(1, 6) n;

-- ---------------------------------------------------------------------------
-- Iniciar: los grupos y los que pasan salen del torneo
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok($$select public.iniciar_torneo(pg_temp.torneo(), pg_temp.grupos('{"grupos": 3}'))$$,
  'P0001', 'Con 6 equipos y grupos de 3 se forman 2 grupos', 'El número de grupos no se elige');
select throws_ok($$select public.iniciar_torneo(pg_temp.torneo(), pg_temp.grupos(
    jsonb_build_object('participantes', (
      select jsonb_agg(jsonb_build_object('inscripcion_id', pg_temp.inscripcion(n),
        'semilla', n, 'grupo', g))
      from (values (1, 3), (2, 2), (3, 2), (4, 1), (5, 1), (6, 2)) x (n, g)))))$$,
  'P0001', 'Cada equipo va en uno de los grupos', 'Un grupo que no existe');
select lives_ok($$select public.iniciar_torneo(pg_temp.torneo(), pg_temp.grupos())$$,
  'El admin inicia la fase de grupos');
reset role;
select results_eq($$select numero, tipo, grupos, clasifican, estado from public.etapas
  where torneo_id = pg_temp.torneo()$$,
  $$values (1::smallint, 'round_robin'::text, 2::smallint, 2::smallint, 'en_curso'::text)$$,
  'Una etapa de round robin con 2 grupos de los que pasan 2');

-- ---------------------------------------------------------------------------
-- Fase de grupos: A termina en ciclo; B, en orden
-- ---------------------------------------------------------------------------

select pg_temp.jugar(4, 5, 4);
select pg_temp.jugar(3, 6, 3);
select pg_temp.jugar(1, 5, 5);
select pg_temp.jugar(2, 6, 2);
select pg_temp.jugar(1, 4, 1);

select pg_temp.como(2);
select throws_ok($$select pg_temp.cerrar(array[1, 2, 4, 3])$$, 'P0001',
  'Faltan partidos por confirmar', 'No se cierra con partidos pendientes');
reset role;
select pg_temp.jugar(2, 3, 2);

select pg_temp.como(21);
select throws_ok($$select pg_temp.cerrar(array[1, 2, 4, 3])$$, '42501', null,
  'Un capitán no cierra la fase');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.cerrar(array[1, 2, 4, 3])$$, 'P0001',
  'Hay un empate en el pase; desempátalo', 'Un empate en el pase no deja cerrar');
select lives_ok(format('select public.desempatar_etapa(%s, array[%s, %s, %s], %L)',
  pg_temp.etapa(1), pg_temp.part(4), pg_temp.part(1), pg_temp.part(5), 'Partido extra'),
  'El admin desempata el grupo A');
select throws_ok($$select pg_temp.cerrar(array[4, 2, 5, 3])$$, 'P0001',
  'La siembra debe incluir a cada equipo clasificado una vez', 'Solo pasan los clasificados');
select lives_ok($$select pg_temp.cerrar(array[4, 2, 1, 3])$$, 'El admin cierra la fase de grupos');
select throws_ok($$select pg_temp.cerrar(array[4, 2, 1, 3])$$, 'P0001',
  'La etapa no está en curso', 'No se cierra dos veces');
reset role;

select results_eq($$select numero, tipo, estado from public.etapas
  where torneo_id = pg_temp.torneo() order by numero$$,
  $$values (1::smallint, 'round_robin'::text, 'finalizada'::text),
    (2::smallint, 'eliminacion_directa', 'en_curso')$$,
  'La fase de grupos termina y empieza la llave');
select is((select count(*) from public.partidos
  where etapa_id = pg_temp.etapa(2) and estado = 'listo'), 2::bigint,
  'Las dos semifinales quedan listas');

-- ---------------------------------------------------------------------------
-- Llave y lugares: los de la llave por ronda; los de grupos, por posición
-- ---------------------------------------------------------------------------

select pg_temp.jugar(4, 3, 4, 2);
select pg_temp.jugar(2, 1, 2, 2);
select pg_temp.jugar(4, 2, 4, 2);

select pg_temp.como(2);
select lives_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()),
  'El admin finaliza');
reset role;
select results_eq($$select e.slug, i.lugar from public.inscripciones i
  join public.equipos e on e.id = i.equipo_id
  where i.torneo_id = pg_temp.torneo() order by i.lugar, e.slug$$,
  $$values ('prueba-grupo-4'::text, 1::smallint), ('prueba-grupo-2', 2::smallint),
    ('prueba-grupo-1', 3::smallint), ('prueba-grupo-3', 3::smallint),
    ('prueba-grupo-5', 5::smallint), ('prueba-grupo-6', 5::smallint)$$,
  'Los terceros de grupo quedan después de los de la llave');

select * from finish();
rollback;
