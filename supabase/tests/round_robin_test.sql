begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos a..d inscritos en "liga" (round robin, BO1); sus
-- capitanes son 11, 21, 31 y 41 y su semilla es su orden. El 2 es admin.
--
-- Calendario (método del círculo):
--   ronda 1: 1-4, 2-3    ronda 2: 1-3, 4-2    ronda 3: 1-2, 3-4
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0007-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(p_letra text) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-rr-' || p_letra $$;

create function pg_temp.torneo() returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-rr-liga' $$;

create function pg_temp.inscripcion(p_letra text) returns bigint
language sql stable security definer as $$
  select id from public.inscripciones
  where torneo_id = pg_temp.torneo() and equipo_id = pg_temp.equipo(p_letra) $$;

create function pg_temp.part(p_letra text) returns bigint
language sql stable security definer as $$
  select id from public.participantes_etapa
  where inscripcion_id = pg_temp.inscripcion(p_letra) $$;

create function pg_temp.p(p_ronda int, p_posicion int) returns bigint
language sql stable security definer as $$
  select id from public.partidos
  where torneo_id = pg_temp.torneo() and ronda = p_ronda and posicion = p_posicion $$;

create function pg_temp.estados(p_ronda int) returns text
language sql stable security definer as $$
  select string_agg(estado, ' ' order by posicion) from public.partidos
  where torneo_id = pg_temp.torneo() and ronda = p_ronda $$;

-- Los dos capitanes reportan que ganó p_ganador, 1-0.
create function pg_temp.jugar(p_ronda int, p_posicion int, p_ganador text)
returns void language plpgsql as $$
declare
  v_capitan int;
begin
  for v_capitan in
    select (ascii(chr(96 + pe.semilla)) - 96) * 10 + 1
    from public.partidos p
    join public.participantes_etapa pe on pe.id in (p.participante_a_id, p.participante_b_id)
    where p.id = pg_temp.p(p_ronda, p_posicion)
  loop
    perform pg_temp.como(v_capitan);
    perform public.reportar_resultado(pg_temp.p(p_ronda, p_posicion), pg_temp.part(p_ganador),
      case when pg_temp.part(p_ganador) = (select participante_a_id from public.partidos
        where id = pg_temp.p(p_ronda, p_posicion)) then 1 else 0 end::smallint,
      case when pg_temp.part(p_ganador) = (select participante_a_id from public.partidos
        where id = pg_temp.p(p_ronda, p_posicion)) then 0 else 1 end::smallint, false);
    reset role;
  end loop;
end $$;

-- Posiciones por letra: "a1 b2 …".
create function pg_temp.tabla() returns text language sql stable as $$
  select string_agg(chr(96 + pe.semilla) || c.posicion, ' '
    order by c.posicion, pe.semilla)
  from public.clasificaciones c
  join public.participantes_etapa pe on pe.id = c.participante_id
  join public.etapas e on e.id = c.etapa_id
  where e.torneo_id = pg_temp.torneo() $$;

create function pg_temp.llave(p_cambios jsonb default '{}') returns jsonb
language sql stable security definer as $$
  select jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 1, 'grupos', 1,
    'participantes', (
      select jsonb_agg(jsonb_build_object(
        'inscripcion_id', pg_temp.inscripcion(l), 'semilla', i, 'grupo', 1))
      from unnest(array['a', 'b', 'c', 'd']) with ordinality x (l, i)),
    'partidos', (
      select jsonb_agg(m || coalesce(p_cambios -> (m ->> 'clave'), '{}') order by (m ->> 'clave')::int)
      from jsonb_array_elements($j$[
        {"clave": 1, "grupo": 1, "ronda": 1, "posicion": 1, "a": 1, "b": 4},
        {"clave": 2, "grupo": 1, "ronda": 1, "posicion": 2, "a": 2, "b": 3},
        {"clave": 3, "grupo": 1, "ronda": 2, "posicion": 1, "a": 1, "b": 3},
        {"clave": 4, "grupo": 1, "ronda": 2, "posicion": 2, "a": 4, "b": 2},
        {"clave": 5, "grupo": 1, "ronda": 3, "posicion": 1, "a": 1, "b": 2},
        {"clave": 6, "grupo": 1, "ronda": 3, "posicion": 2, "a": 3, "b": 4}
      ]$j$::jsonb) m
      where not (p_cambios ? ('sin_' || (m ->> 'clave'))))) $$;

create function pg_temp.iniciar(p_datos jsonb) returns void language sql as
$$ select public.iniciar_torneo(pg_temp.torneo(), p_datos) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'rr' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_rr' || n from unnest(array[2, 11, 21, 31, 41]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');

insert into public.equipos (nombre, slug, creado_por)
select 'Prueba rr ' || l, 'prueba-rr-' || l, pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c', 'd']) with ordinality x (l, i);
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(l), pg_temp.u(i::int * 10 + 1), 'titular', 'mid', true, 'propietario',
  pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c', 'd']) with ordinality x (l, i);

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
values ('Liga', 'prueba-rr-liga', 'round_robin', 'fijo', now() - interval '3 days',
  now() - interval '2 hours', now() - interval '1 hour', 8, 4, 0, 'fija', 0,
  'publicado', now(), pg_temp.u(2));
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
values (pg_temp.torneo(), 1, 10000, pg_temp.u(2));
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(), pg_temp.equipo(l), pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c', 'd']) with ordinality x (l, i);

-- ---------------------------------------------------------------------------
-- Iniciar: cada par del grupo juega una vez, sin enlaces
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok($$select pg_temp.iniciar(pg_temp.llave('{"sin_6": true}'))$$, 'P0001',
  'Cada par de equipos del grupo juega una vez', 'Falta un partido');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave('{"6": {"a": 1, "b": 4}}'))$$, 'P0001',
  'Cada par de equipos del grupo juega una vez', 'Un par repetido');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave('{"6": {"grupo": 2}}'))$$, 'P0001',
  'Cada par de equipos del grupo juega una vez', 'Un partido fuera del grupo');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave('{"1": {"ganador": 3, "lado_ganador": "a"}}'))$$,
  'P0001', 'En round robin no hay enlaces', 'Sin enlaces');
select lives_ok($$select pg_temp.iniciar(pg_temp.llave())$$, 'El admin inicia la liga');
reset role;

select results_eq($$select tipo, grupos, estado from public.etapas
  where torneo_id = pg_temp.torneo()$$,
  $$values ('round_robin'::text, 1::smallint, 'en_curso'::text)$$, 'Una etapa de round robin');
select is(pg_temp.estados(1), 'listo listo', 'La primera ronda empieza lista');
select is(pg_temp.estados(2), 'pendiente pendiente', 'La segunda espera');
select is((select count(*) from public.notificaciones n
  join public.partidos p on p.id = n.partido_id
  where n.tipo = 'partido_listo' and p.torneo_id = pg_temp.torneo()),
  4::bigint, 'Se avisa a los cuatro capitanes');
select is((select count(*) from public.partidos where torneo_id = pg_temp.torneo() and mejor_de = 1),
  6::bigint, 'Todos al mejor de 1');

-- ---------------------------------------------------------------------------
-- Las rondas se abren una tras otra
-- ---------------------------------------------------------------------------

select pg_temp.jugar(1, 1, 'a');
select is(pg_temp.estados(2), 'pendiente pendiente', 'Con un partido pendiente no abre la ronda');
select pg_temp.jugar(1, 2, 'b');
select is(pg_temp.estados(2), 'listo listo', 'Terminada la ronda 1, abre la 2');
select pg_temp.jugar(2, 1, 'a');
select pg_temp.jugar(2, 2, 'd');
select pg_temp.jugar(3, 1, 'a');
select pg_temp.jugar(3, 2, 'c');

-- ---------------------------------------------------------------------------
-- Posiciones: a ganó todo; b, c y d se ganaron en ciclo y siguen empatados
-- ---------------------------------------------------------------------------

select pg_temp.como();
select is(pg_temp.tabla(), 'a1 b2 c2 d2', 'Anónimo ve las posiciones; el empate se comparte');
reset role;
select results_eq($$select c.jugados, c.ganados, c.perdidos, c.juegos_favor, c.juegos_contra
  from public.clasificaciones c where c.participante_id = pg_temp.part('a')$$,
  $$values (3::bigint, 3::bigint, 0::bigint, 3::bigint, 0::bigint)$$, 'Con sus números');

-- Un premio en un lugar empatado no deja finalizar.
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
values (pg_temp.torneo(), 2, 1, pg_temp.u(2));
select pg_temp.como(2);
select throws_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()), 'P0001',
  'Hay un empate en un lugar con premio; desempátalo', 'Con un empate premiado no finaliza');
reset role;

-- ---------------------------------------------------------------------------
-- Desempate: lo decide un admin, con motivo
-- ---------------------------------------------------------------------------

create function pg_temp.desempatar(p_letras text[], p_motivo text default 'Partido extra')
returns void language sql as $$
  select public.desempatar_etapa(
    (select id from public.etapas where torneo_id = pg_temp.torneo()),
    (select array_agg(pg_temp.part(l) order by i) from unnest(p_letras) with ordinality x (l, i)),
    p_motivo) $$;

select pg_temp.como(21);
select throws_ok($$select pg_temp.desempatar(array['c', 'b', 'd'])$$, '42501', null,
  'Un capitán no desempata');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.desempatar(array['c', 'b', 'd'], null)$$, 'P0001',
  'El motivo es obligatorio', 'Desempatar pide motivo');
select throws_ok(format('select public.desempatar_etapa(%s, array[%s]::bigint[], %L)',
  (select id from public.etapas where torneo_id = pg_temp.torneo()), 999999, 'x'), 'P0001',
  'Los equipos deben ser del mismo grupo de la etapa', 'Solo equipos de la etapa');
select lives_ok($$select pg_temp.desempatar(array['c', 'b', 'd'])$$, 'El admin desempata');
reset role;
select is(pg_temp.tabla(), 'a1 c2 b3 d4', 'El orden del admin rompe el empate');
select is((select count(*) from privado.auditoria where accion = 'desempatar_etapa'), 1::bigint,
  'Queda auditado');

select pg_temp.como(2);
select lives_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()),
  'Sin empates premiados, finaliza');
reset role;
select results_eq($$select e.slug, i.lugar from public.inscripciones i
  join public.equipos e on e.id = i.equipo_id
  where i.torneo_id = pg_temp.torneo() order by i.lugar$$,
  $$values ('prueba-rr-a'::text, 1::smallint), ('prueba-rr-c', 2::smallint),
    ('prueba-rr-b', 3::smallint), ('prueba-rr-d', 4::smallint)$$,
  'Los lugares salen de las posiciones');

select * from finish();
rollback;
