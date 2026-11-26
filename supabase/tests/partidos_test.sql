begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos a..e inscritos en ese orden en "copa"; sus
-- capitanes son 11, 21, 31, 41 y 51, y su semilla es su orden (a = 1). El 1
-- es un usuario normal y el 2 y el 3, admins.
--
-- Llave de 8 con 5 equipos (el generador de TypeScript la arma igual):
--   p1: 1 contra bye   -> p5.a      p5: p1 contra p2 -> p7.a
--   p2: 4 contra 5     -> p5.b      p6: p3 contra p4 -> p7.b
--   p3: 2 contra bye   -> p6.a      p7: final
--   p4: 3 contra bye   -> p6.b
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0006-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(p_letra text) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-partido-' || p_letra $$;

create function pg_temp.torneo(p_slug text default 'copa') returns bigint
language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-par-' || p_slug $$;

create function pg_temp.inscripcion(p_letra text, p_slug text default 'copa') returns bigint
language sql stable security definer as $$
  select id from public.inscripciones
  where torneo_id = pg_temp.torneo(p_slug) and equipo_id = pg_temp.equipo(p_letra) $$;

-- Partido por su número en el diagrama (ronda y posición).
create function pg_temp.p(n int) returns bigint language sql stable security definer as $$
  select p.id from public.partidos p
  where p.torneo_id = pg_temp.torneo()
    and p.ronda = case when n <= 4 then 1 when n <= 6 then 2 else 3 end
    and p.posicion = case when n <= 4 then n when n <= 6 then n - 4 else 1 end $$;

create function pg_temp.part(p_letra text) returns bigint
language sql stable security definer as $$
  select id from public.participantes_etapa
  where inscripcion_id = pg_temp.inscripcion(p_letra) $$;

-- Estado, lados y ganador por letra.
create function pg_temp.partido(n int) returns text
language sql stable security definer as $$
  select p.estado || ' ' || coalesce(chr(96 + a.semilla), '-') || ' '
    || coalesce(chr(96 + b.semilla), '-') || ' ' || coalesce(chr(96 + g.semilla), '-')
  from public.partidos p
  left join public.participantes_etapa a on a.id = p.participante_a_id
  left join public.participantes_etapa b on b.id = p.participante_b_id
  left join public.participantes_etapa g on g.id = p.ganador_id
  where p.id = pg_temp.p(n) $$;

create function pg_temp.avisos(p_tipo text) returns text
language sql stable security definer as $$
  select coalesce(string_agg(substring(pr.nombre_usuario from '\d+$'), ' '
    order by substring(pr.nombre_usuario from '\d+$')::int), '')
  from public.notificaciones n join public.perfiles pr on pr.id = n.perfil_id
  -- Solo los de esta prueba: la base local puede traer datos de otras.
  where n.tipo = p_tipo and pr.nombre_usuario like 'prueba\_par%' $$;

create function pg_temp.reportar(n int, p_ganador text, a int, b int, p_ausencia boolean default false)
returns void language sql as $$
  select public.reportar_resultado(pg_temp.p(n), pg_temp.part(p_ganador),
    case when p_ausencia then null else a end::smallint,
    case when p_ausencia then null else b end::smallint, p_ausencia) $$;

-- La llave del diagrama, con los cambios que se pidan a sus partidos.
create function pg_temp.llave(p_cambios jsonb default '{}') returns jsonb
language sql stable security definer as $$
  select jsonb_build_object(
    'mejor_de', 3, 'mejor_de_final', 5,
    'participantes', (
      select jsonb_agg(jsonb_build_object('inscripcion_id', pg_temp.inscripcion(l), 'semilla', i))
      from unnest(array['a', 'b', 'c', 'd', 'e']) with ordinality x (l, i)),
    'partidos', (
      select jsonb_agg(m || coalesce(p_cambios -> (m ->> 'clave'), '{}') order by (m ->> 'clave')::int)
      from jsonb_array_elements($j$[
        {"clave": 1, "llave": "principal", "ronda": 1, "posicion": 1, "a": 1, "b": null, "ganador": 5, "lado_ganador": "a"},
        {"clave": 2, "llave": "principal", "ronda": 1, "posicion": 2, "a": 4, "b": 5, "ganador": 5, "lado_ganador": "b"},
        {"clave": 3, "llave": "principal", "ronda": 1, "posicion": 3, "a": 2, "b": null, "ganador": 6, "lado_ganador": "a"},
        {"clave": 4, "llave": "principal", "ronda": 1, "posicion": 4, "a": 3, "b": null, "ganador": 6, "lado_ganador": "b"},
        {"clave": 5, "llave": "principal", "ronda": 2, "posicion": 1, "a": null, "b": null, "ganador": 7, "lado_ganador": "a"},
        {"clave": 6, "llave": "principal", "ronda": 2, "posicion": 2, "a": null, "b": null, "ganador": 7, "lado_ganador": "b"},
        {"clave": 7, "llave": "principal", "ronda": 3, "posicion": 1, "a": null, "b": null, "ganador": null, "lado_ganador": null}
      ]$j$::jsonb) m)) $$;

create function pg_temp.iniciar(p_datos jsonb, p_slug text default 'copa')
returns void language sql as
$$ select public.iniciar_torneo(pg_temp.torneo(p_slug), p_datos) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'par' || n || '@prueba.test'
from unnest(array[1, 2, 3, 11, 21, 31, 41, 51]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_par' || n from unnest(array[1, 2, 3, 11, 21, 31, 41, 51]) n;
insert into privado.roles_plataforma (perfil_id, rol)
values (pg_temp.u(2), 'admin'), (pg_temp.u(3), 'admin');

insert into public.equipos (nombre, slug, creado_por)
select 'Prueba partido ' || l, 'prueba-partido-' || l, pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c', 'd', 'e']) with ordinality x (l, i);
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, creado_por)
select pg_temp.equipo(l), pg_temp.u(i::int * 10 + 1), 'titular', 'mid', true,
  pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c', 'd', 'e']) with ordinality x (l, i);

-- Publicado, con la inscripción cerrada y el inicio hace una hora.
create function pg_temp.abrir(p_slug text, p_cambios jsonb default '{}') returns void
language sql as $$
  insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
    inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
    tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, equipos_por_grupo,
    clasifican_por_grupo, creado_por)
  select 'Torneo ' || p_slug, 'prueba-par-' || p_slug, d.formato, 'fijo',
    now() - interval '3 days', d.inscripcion_cierra_en, d.inicio_en, 8, 4, 0,
    'fija', 0, d.estado, d.publicado_en, d.equipos_por_grupo, d.clasifican_por_grupo,
    pg_temp.u(2)
  from jsonb_populate_record(null::public.torneos, jsonb_build_object(
    'formato', 'eliminacion_directa', 'estado', 'publicado', 'publicado_en', now(),
    'inscripcion_cierra_en', now() - interval '2 hours',
    'inicio_en', now() - interval '1 hour') || p_cambios) d;
  insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
  values (pg_temp.torneo(p_slug), 1, 10000, pg_temp.u(2));
$$;

select pg_temp.abrir('copa');
select pg_temp.abrir('abierto', jsonb_build_object(
  'inscripcion_cierra_en', now() + interval '1 hour', 'inicio_en', now() + interval '2 hours'));
select pg_temp.abrir('corto');
select pg_temp.abrir('suizo', '{"formato": "play_ins"}');

insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(t), pg_temp.equipo(l), pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c', 'd', 'e']) with ordinality x (l, i)
cross join unnest(array['copa', 'abierto', 'suizo']) t;
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo('corto'), pg_temp.equipo(l), pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c']) with ordinality x (l, i);

-- ---------------------------------------------------------------------------
-- Estructura
-- ---------------------------------------------------------------------------

select is_empty($$
  select t.t, r.r, p.p
  from (values ('public.etapas'), ('public.participantes_etapa'), ('public.partidos'),
    ('public.reportes_partido')) t (t)
  cross join (values ('anon'), ('authenticated'), ('service_role')) r (r)
  cross join (values ('insert'), ('update'), ('delete'), ('truncate')) p (p)
  where has_table_privilege(r.r, t.t, p.p)
$$, 'Nadie escribe directo en etapas, partidos ni reportes');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado'
    and p.proname in ('guardar_etapa', 'llenar_lado', 'confirmar_partido', 'validar_marcador',
      'avisar_partido', 'revisar_partidos_vencidos', 'lado_del_capitan')
    and (has_function_privilege('authenticated', p.oid, 'execute')
      or has_function_privilege('anon', p.oid, 'execute'))
$$, 'Un usuario no ejecuta las funciones internas de partidos');

select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado'
    and p.proname in ('guardar_etapa', 'llenar_lado', 'confirmar_partido', 'validar_marcador',
      'avisar_partido', 'revisar_partidos_vencidos', 'lado_del_capitan')),
  7::bigint, 'Las funciones internas existen');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privado')
    and p.proname in ('iniciar_torneo', 'reportar_resultado', 'resolver_partido',
      'finalizar_torneo')
    and (has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('service_role', p.oid, 'execute'))
$$, 'Ni anónimo ni el servidor manejan partidos');

-- ---------------------------------------------------------------------------
-- Grupos: se configuran al crear el torneo
-- ---------------------------------------------------------------------------

select throws_ok($$select pg_temp.abrir('g1', '{"formato": "grupos"}')$$, '23514', null,
  'Un torneo de grupos exige su configuración');
select lives_ok($$select pg_temp.abrir('g2',
  '{"formato": "grupos", "equipos_por_grupo": 4, "clasifican_por_grupo": 2}')$$,
  'Con tamaño de grupo y clasificados, sí');
select throws_ok($$select pg_temp.abrir('g3',
  '{"formato": "grupos", "equipos_por_grupo": 4, "clasifican_por_grupo": 4}')$$, '23514', null,
  'No pueden pasar todos');
select throws_ok($$select pg_temp.abrir('g4',
  '{"equipos_por_grupo": 4, "clasifican_por_grupo": 2}')$$, '23514', null,
  'Otro formato no lleva grupos');

-- ---------------------------------------------------------------------------
-- Iniciar
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select throws_ok($$select pg_temp.iniciar(pg_temp.llave())$$, '42501', null,
  'Un capitán no inicia el torneo');
reset role;
select pg_temp.como();
select throws_ok($$select pg_temp.iniciar(pg_temp.llave())$$, '42501', null,
  'Anónimo tampoco');
reset role;

select pg_temp.como(2);
select throws_ok($$select pg_temp.iniciar(pg_temp.llave(), 'abierto')$$, 'P0001',
  'Las inscripciones siguen abiertas', 'Con la inscripción abierta no se inicia');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave(), 'corto')$$, 'P0001',
  'No se alcanzó el mínimo de equipos', 'Sin el mínimo no se inicia');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave(), 'suizo')$$, 'P0001',
  'Este formato todavía no se puede iniciar', 'Play-ins, todavía no');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave() || jsonb_build_object(
    'participantes', (pg_temp.llave() -> 'participantes') - 4))$$, 'P0001',
  'La siembra debe incluir a cada equipo inscrito una vez', 'Falta un equipo en la siembra');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave('{"2": {"b": 1}}'))$$, 'P0001',
  'Cada equipo empieza en un solo partido', 'Un equipo en dos partidos');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave('{"5": {"ganador": 1}}'))$$, 'P0001',
  'Un partido solo puede pasar a uno posterior', 'Un enlace hacia atrás');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave('{"2": {"lado_ganador": "a"}}'))$$,
  'P0001', 'Un lado no puede recibir a dos equipos', 'Dos partidos al mismo lado');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave() || '{"mejor_de_final": 2}')$$,
  '23514', null, 'El mejor de es 1, 3 o 5');
select lives_ok($$select pg_temp.iniciar(pg_temp.llave())$$, 'El admin inicia el torneo');
select throws_ok($$select pg_temp.iniciar(pg_temp.llave())$$, 'P0001',
  'El torneo no está publicado', 'No se inicia dos veces');
reset role;

select is((select estado from public.torneos where id = pg_temp.torneo()), 'en_curso',
  'El torneo queda en curso');
select results_eq($$select numero, tipo, estado from public.etapas
  where torneo_id = pg_temp.torneo()$$,
  $$values (1::smallint, 'eliminacion_directa'::text, 'en_curso'::text)$$,
  'Con su primera etapa');
select is(pg_temp.partido(1), 'bye a - a', 'El 1 avanza por bye');
select is(pg_temp.partido(2), 'listo d e -', 'd contra e está listo');
select is(pg_temp.partido(5), 'pendiente a - -', 'a espera rival en semifinal');
select is(pg_temp.partido(6), 'listo b c -', 'b y c llegan por bye y su partido está listo');
select is(pg_temp.partido(7), 'pendiente - - -', 'La final espera');
select is(pg_temp.avisos('partido_listo'), '21 31 41 51',
  'Se avisa a los capitanes de los partidos listos');

-- ---------------------------------------------------------------------------
-- Lectura
-- ---------------------------------------------------------------------------

select pg_temp.como();
select is((select count(*) from public.partidos where torneo_id = pg_temp.torneo()),
  7::bigint, 'Anónimo ve la llave de un torneo publicado');
select throws_ok($$select public.reportar_antes_de(p) from public.partidos p limit 1$$,
  '42501', null, 'Anónimo no ve el plazo');
reset role;
select pg_temp.como(41);
select ok((select public.reportar_antes_de(p) from public.partidos p where p.id = pg_temp.p(2))
  = (select greatest(p.listo_en, now() - interval '1 hour') + interval '3 hours 25 minutes'
     from public.partidos p where p.id = pg_temp.p(2)),
  'El plazo de una BO3: 15 min, 3 horas y 10 min desde que está listo');
reset role;

-- ---------------------------------------------------------------------------
-- Reportar: dos reportes iguales confirman
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select throws_ok($$select pg_temp.reportar(2, 'd', 2, 0)$$, '42501', null,
  'Un capitán que no juega el partido no reporta');
reset role;
select pg_temp.como(41);
select throws_ok($$select pg_temp.reportar(2, 'd', 2, 2)$$, 'P0001',
  'El marcador no corresponde al mejor de', 'Un empate no es marcador');
select throws_ok($$select pg_temp.reportar(2, 'd', 1, 2)$$, 'P0001',
  'El marcador no corresponde al mejor de', 'El ganador tiene la mayoría');
select throws_ok($$select pg_temp.reportar(2, 'a', 2, 0)$$, 'P0001',
  'El ganador debe ser uno de los dos equipos', 'El ganador juega el partido');
select throws_ok($$select pg_temp.reportar(7, 'd', 3, 0)$$, 'P0001',
  'El partido no está listo', 'Un partido sin rivales no se reporta');
select lives_ok($$select pg_temp.reportar(2, 'd', 2, 0)$$, 'El capitán de d reporta');
select throws_ok($$select pg_temp.reportar(2, 'd', 2, 0)$$, 'P0001',
  'Tu equipo ya reportó este partido', 'No reporta dos veces');
reset role;
select is(pg_temp.partido(2), 'listo d e -', 'Con un reporte sigue esperando');
select is(pg_temp.avisos('resultado_reportado'), '51', 'Se avisa al otro capitán');

select pg_temp.como(21);
select is((select count(*) from public.reportes_partido where partido_id = pg_temp.p(2)),
  0::bigint, 'Otros capitanes no ven el reporte');
reset role;
select pg_temp.como(51);
select is((select count(*) from public.reportes_partido where partido_id = pg_temp.p(2)),
  1::bigint, 'El rival sí');
select lives_ok($$select pg_temp.reportar(2, 'd', 2, 0)$$, 'El rival reporta lo mismo');
reset role;
select is(pg_temp.partido(2), 'confirmado d e d', 'Dos reportes iguales confirman');
select results_eq($$select juegos_a, juegos_b, por_ausencia, confirmado_por
  from public.partidos where id = pg_temp.p(2)$$,
  $$values (2::smallint, 0::smallint, false, null::uuid)$$, 'Con su marcador');
select is(pg_temp.partido(5), 'listo a d -', 'd pasa a la semifinal, que queda lista');
select is(pg_temp.avisos('partido_listo'), '11 21 31 41 41 51',
  'Se avisa a los capitanes de la semifinal');

-- ---------------------------------------------------------------------------
-- Reportes distintos: revisión de un admin
-- ---------------------------------------------------------------------------

select pg_temp.como(21);
select lives_ok($$select pg_temp.reportar(6, 'b', 2, 1)$$, 'b dice que ganó');
reset role;
select pg_temp.como(31);
select lives_ok($$select pg_temp.reportar(6, 'c', 1, 2)$$, 'c dice que ganó');
reset role;
select results_eq($$select estado, motivo_revision from public.partidos
  where id = pg_temp.p(6)$$, $$values ('en_revision'::text, 'reportes_distintos'::text)$$,
  'Si no coinciden, lo revisa un admin');
select is(pg_temp.avisos('partido_en_revision'), '2 3', 'Se avisa a los admins');

select pg_temp.como(21);
select throws_ok(format('select public.resolver_partido(%s, %s, %L, false, 1::smallint, 2::smallint)',
  pg_temp.p(6), pg_temp.part('c'), 'x'), '42501', null, 'Un capitán no resuelve');
reset role;
select pg_temp.como(2);
select throws_ok(format('select public.resolver_partido(%s, %s, null, false, 1::smallint, 2::smallint)',
  pg_temp.p(6), pg_temp.part('c')), 'P0001', 'El motivo es obligatorio', 'Resolver pide motivo');
select lives_ok(format('select public.resolver_partido(%s, %s, %L, false, 1::smallint, 2::smallint)',
  pg_temp.p(6), pg_temp.part('c'), 'Captura de c'), 'El admin resuelve');
reset role;
select is(pg_temp.partido(6), 'confirmado b c c', 'Gana c');
select is((select confirmado_por from public.partidos where id = pg_temp.p(6)), pg_temp.u(2),
  'Queda quién decidió');
select is(pg_temp.partido(7), 'pendiente - c -', 'c llega a la final');
select is(pg_temp.avisos('partido_resuelto'), '21 31', 'Se avisa a los dos capitanes');
select results_eq(format($$select actor_id, motivo from privado.auditoria
  where tabla = 'partidos' and registro_id = '%s'$$, pg_temp.p(6)),
  $$values (pg_temp.u(2), 'Captura de c'::text)$$, 'Y queda auditado');

-- ---------------------------------------------------------------------------
-- Plazo vencido: revisión de un admin; nada se confirma solo
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select lives_ok($$select pg_temp.reportar(5, 'a', 0, 0, true)$$,
  'a reporta que d no se presentó');
select throws_ok($$select pg_temp.reportar(5, 'a', 2, 0, true)$$, 'P0001',
  'Tu equipo ya reportó este partido', 'Ya reportó');
reset role;
select lives_ok('select privado.revisar_partidos_vencidos()', 'La tarea corre a tiempo');
select is(pg_temp.partido(5), 'listo a d -', 'Dentro del plazo no cambia');

-- El plazo corre desde que está listo o desde el inicio, lo que pase después.
update public.torneos set inscripcion_cierra_en = now() - interval '6 hours',
  inicio_en = now() - interval '5 hours' where id = pg_temp.torneo();
update public.partidos set listo_en = now() - interval '4 hours' where id = pg_temp.p(5);
select lives_ok('select privado.revisar_partidos_vencidos()', 'La tarea corre vencido el plazo');
select results_eq($$select estado, motivo_revision from public.partidos
  where id = pg_temp.p(5)$$, $$values ('en_revision'::text, 'sin_reporte'::text)$$,
  'Sin los dos reportes, lo revisa un admin');
select is(pg_temp.avisos('partido_en_revision'), '2 2 3 3', 'Se avisa a los admins');

select pg_temp.como(41);
select lives_ok($$select pg_temp.reportar(5, 'd', 0, 2)$$, 'Un reporte tardío se guarda');
reset role;
select is(pg_temp.partido(5), 'en_revision a d -', 'Pero no confirma nada');

select pg_temp.como(2);
select throws_ok(format('select public.resolver_partido(%s, %s, %L, true, 2::smallint, 0::smallint)',
  pg_temp.p(5), pg_temp.part('a'), 'x'), 'P0001',
  'Por ausencia no lleva marcador', 'Por ausencia no lleva juegos');
select lives_ok(format('select public.resolver_partido(%s, %s, %L, true, null, null)',
  pg_temp.p(5), pg_temp.part('a'), 'd no se presentó'), 'El admin da el W.O.');
reset role;
select is(pg_temp.partido(7), 'listo a c -', 'La final queda lista');

-- La tarea no toca torneos que no estén en curso.
update public.partidos set listo_en = now() - interval '9 hours' where id = pg_temp.p(7);
update public.torneos set estado = 'cancelado' where id = pg_temp.torneo();
select privado.revisar_partidos_vencidos();
select is(pg_temp.partido(7), 'listo a c -', 'Torneo cancelado: la tarea no lo revisa');
update public.torneos set estado = 'en_curso' where id = pg_temp.torneo();
update public.partidos set listo_en = now() where id = pg_temp.p(7);

-- ---------------------------------------------------------------------------
-- Finalizar
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()), 'P0001',
  'Faltan partidos por confirmar', 'No se finaliza con la final pendiente');
reset role;

select pg_temp.como(11);
select throws_ok($$select pg_temp.reportar(7, 'a', 2, 1)$$, 'P0001',
  'El marcador no corresponde al mejor de', 'La final es BO5');
select lives_ok($$select pg_temp.reportar(7, 'a', 3, 1)$$, 'a reporta la final');
select throws_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()), '42501',
  null, 'Un capitán no finaliza');
reset role;
select pg_temp.como(31);
select lives_ok($$select pg_temp.reportar(7, 'a', 3, 1)$$, 'c confirma');
reset role;

select pg_temp.como(2);
select lives_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()),
  'El admin finaliza');
reset role;
select is((select estado from public.torneos where id = pg_temp.torneo()), 'finalizado',
  'El torneo queda finalizado');
select is((select estado from public.etapas where torneo_id = pg_temp.torneo()), 'finalizada',
  'Y su etapa');
select results_eq($$select e.slug, i.lugar from public.inscripciones i
  join public.equipos e on e.id = i.equipo_id
  where i.torneo_id = pg_temp.torneo() order by i.lugar, e.slug$$,
  $$values ('prueba-partido-a'::text, 1::smallint), ('prueba-partido-c', 2::smallint),
    ('prueba-partido-b', 3::smallint), ('prueba-partido-d', 3::smallint),
    ('prueba-partido-e', 5::smallint)$$,
  'Lugares: campeón, finalista, semifinalistas y los de primera ronda');

update public.inscripciones set estado = 'cancelada', cancelada_en = now()
where equipo_id = pg_temp.equipo('e') and torneo_id <> pg_temp.torneo();
select pg_temp.como(51);
select lives_ok(format('select public.disolver_equipo(%s)', pg_temp.equipo('e')),
  'Finalizado, el equipo se puede disolver');
reset role;

select * from finish();
rollback;
