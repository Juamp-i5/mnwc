begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos 1..5 inscritos en "suizo" (BO1); el capitán del
-- equipo n es 10 n + 1 y su semilla es n. El 2 es admin. Con 5 equipos se
-- juegan 3 rondas y cada ronda descansa uno.
--   ronda 1: 1-3, 2-4, descansa 5
--   ronda 2: 1-2, 5-3, descansa 4
--   ronda 3: 1-5, 3-4, descansa 2
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0010-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-suizo-' || n $$;

create function pg_temp.torneo() returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-suizo-copa' $$;

create function pg_temp.etapa() returns bigint language sql stable security definer as
$$ select id from public.etapas where torneo_id = pg_temp.torneo() $$;

create function pg_temp.inscripcion(n int) returns bigint
language sql stable security definer as $$
  select id from public.inscripciones
  where torneo_id = pg_temp.torneo() and equipo_id = pg_temp.equipo(n) $$;

create function pg_temp.part(n int) returns bigint
language sql stable security definer as $$
  select id from public.participantes_etapa where inscripcion_id = pg_temp.inscripcion(n) $$;

create function pg_temp.p(x int, y int) returns bigint
language sql stable security definer as $$
  select id from public.partidos
  where etapa_id = pg_temp.etapa()
    and pg_temp.part(x) in (participante_a_id, participante_b_id)
    and pg_temp.part(y) in (participante_a_id, participante_b_id) $$;

-- Estado de cada partido de la ronda: "1-3 listo, 5 bye".
create function pg_temp.ronda(p_ronda int) returns text
language sql stable security definer as $$
  select string_agg(a.semilla || coalesce('-' || b.semilla, '') || ' ' || p.estado, ', '
    order by p.posicion)
  from public.partidos p
  join public.participantes_etapa a on a.id = p.participante_a_id
  left join public.participantes_etapa b on b.id = p.participante_b_id
  where p.etapa_id = pg_temp.etapa() and p.ronda = p_ronda $$;

create function pg_temp.jugar(x int, y int, p_ganador int) returns void
language plpgsql as $$
declare
  v_partido public.partidos;
  v_capitan int;
begin
  select * into v_partido from public.partidos where id = pg_temp.p(x, y);
  foreach v_capitan in array array[x * 10 + 1, y * 10 + 1] loop
    perform pg_temp.como(v_capitan);
    perform public.reportar_resultado(v_partido.id, pg_temp.part(p_ganador),
      case when v_partido.participante_a_id = pg_temp.part(p_ganador) then 1 else 0 end::smallint,
      case when v_partido.participante_a_id = pg_temp.part(p_ganador) then 0 else 1 end::smallint,
      false);
    reset role;
  end loop;
end $$;

-- Una ronda: pares de semillas; un par con b nulo es el descanso.
create function pg_temp.pares(p_pares int[][]) returns jsonb language sql immutable as $$
  select jsonb_agg(jsonb_build_object('clave', i, 'ronda', 1, 'posicion', i,
    'a', p_pares[i][1], 'b', nullif(p_pares[i][2], 0)) order by i)
  from generate_subscripts(p_pares, 1) i $$;

create function pg_temp.inicio(p_pares int[][], p_cambios jsonb default '{}') returns jsonb
language sql stable security definer as $$
  select jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 1, 'rondas', 3,
    'participantes', (
      select jsonb_agg(jsonb_build_object('inscripcion_id', pg_temp.inscripcion(n), 'semilla', n))
      from generate_series(1, 5) n),
    'partidos', pg_temp.pares(p_pares)) || p_cambios $$;

create function pg_temp.generar(p_pares int[][]) returns void language sql as $$
  select public.generar_ronda(pg_temp.etapa(), jsonb_build_object('partidos', pg_temp.pares(p_pares))) $$;

-- Posiciones: "1:1 2:2 …" por semilla.
create function pg_temp.tabla() returns text language sql stable as $$
  select string_agg(pe.semilla || ':' || c.posicion, ' ' order by pe.semilla)
  from public.clasificaciones c
  join public.participantes_etapa pe on pe.id = c.participante_id
  where c.etapa_id = pg_temp.etapa() $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'sui' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41, 51]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_sui' || n from unnest(array[2, 11, 21, 31, 41, 51]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba suizo ' || n, 'prueba-suizo-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 5) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario', pg_temp.u(n * 10 + 1)
from generate_series(1, 5) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
values ('Suizo', 'prueba-suizo-copa', 'suizo', 'fijo', now() - interval '3 days',
  now() - interval '2 hours', now() - interval '1 hour', 8, 4, 0, 'fija', 0,
  'publicado', now(), pg_temp.u(2));
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
values (pg_temp.torneo(), 1, 10000, pg_temp.u(2));
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(), pg_temp.equipo(n), pg_temp.u(n * 10 + 1) from generate_series(1, 5) n;

-- ---------------------------------------------------------------------------
-- Iniciar: solo la primera ronda; el que descansa gana
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok($$select public.iniciar_torneo(pg_temp.torneo(),
    pg_temp.inicio(array[[1, 3], [2, 4], [5, 0]], '{"rondas": 2}'))$$, 'P0001',
  'Un suizo de 5 equipos se juega a 3 rondas', 'Las rondas no se eligen');
select throws_ok($$select public.iniciar_torneo(pg_temp.torneo(),
    pg_temp.inicio(array[[1, 3], [2, 1], [5, 0]]))$$, 'P0001',
  'Cada equipo juega una vez por ronda', 'Un equipo dos veces');
select throws_ok($$select public.iniciar_torneo(pg_temp.torneo(),
    pg_temp.inicio(array[[1, 3], [2, 0], [4, 0], [5, 0]]))$$, 'P0001',
  'Solo descansa un equipo por ronda, y solo si son impares', 'Dos descansos');
select lives_ok($$select public.iniciar_torneo(pg_temp.torneo(),
    pg_temp.inicio(array[[1, 3], [2, 4], [5, 0]]))$$, 'El admin inicia el suizo');
reset role;
select results_eq($$select tipo, rondas from public.etapas where id = pg_temp.etapa()$$,
  $$values ('suizo'::text, 3::smallint)$$, 'Una etapa suiza de 3 rondas');
select is(pg_temp.ronda(1), '1-3 listo, 2-4 listo, 5 bye', 'La primera ronda, con un descanso');

-- ---------------------------------------------------------------------------
-- Generar la siguiente ronda: sin repetir cruces ni descansos
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok($$select pg_temp.generar(array[[1, 2], [5, 3], [4, 0]])$$, 'P0001',
  'Faltan partidos por confirmar', 'Con la ronda pendiente no se genera otra');
reset role;
select pg_temp.jugar(1, 3, 1);
select pg_temp.jugar(2, 4, 2);

select pg_temp.como(21);
select throws_ok($$select pg_temp.generar(array[[1, 2], [5, 3], [4, 0]])$$, '42501', null,
  'Un capitán no genera rondas');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.generar(array[[1, 3], [2, 5], [4, 0]])$$, 'P0001',
  'Un cruce no se puede repetir', 'Sin revancha');
select throws_ok($$select pg_temp.generar(array[[1, 2], [3, 4], [5, 0]])$$, 'P0001',
  'Un equipo no puede descansar dos veces', 'Sin dos descansos');
select lives_ok($$select pg_temp.generar(array[[1, 2], [5, 3], [4, 0]])$$, 'Genera la ronda 2');
reset role;
select is(pg_temp.ronda(2), '1-2 listo, 5-3 listo, 4 bye', 'La ronda 2');

select pg_temp.jugar(1, 2, 1);
select pg_temp.jugar(5, 3, 5);
select pg_temp.como(2);
select lives_ok($$select pg_temp.generar(array[[1, 5], [3, 4], [2, 0]])$$, 'Genera la ronda 3');
reset role;
select pg_temp.jugar(1, 5, 1);

select pg_temp.como(2);
select throws_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()), 'P0001',
  'Faltan partidos por confirmar', 'Con la ronda 3 pendiente no finaliza');
reset role;
select pg_temp.jugar(3, 4, 4);
select pg_temp.como(2);
select throws_ok($$select pg_temp.generar(array[[1, 4], [2, 5], [3, 0]])$$, 'P0001',
  'El suizo ya jugó todas sus rondas', 'No hay ronda 4');
reset role;

-- ---------------------------------------------------------------------------
-- Posiciones: victorias y después Buchholz (las victorias de sus rivales)
-- ---------------------------------------------------------------------------

-- 1: 3 victorias. 2, 4 y 5: 2 cada uno; Buchholz 2 = 5 (rivales 4 y 1),
-- 5 = 3 (rivales 3 y 1), 4 = 2 (rivales 2 y 3). 3: ninguna.
select pg_temp.como();
select is(pg_temp.tabla(), '1:1 2:2 3:5 4:4 5:3', 'Anónimo ve la tabla suiza');
select results_eq($$select ganados, buchholz from public.clasificaciones
  where participante_id = pg_temp.part(2)$$,
  $$values (2::bigint, 5::bigint)$$, 'El descanso cuenta como victoria y no suma rival');
reset role;

select pg_temp.como(2);
select lives_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()), 'Finaliza');
reset role;
select is((select string_agg(e.slug || ':' || i.lugar, ' ' order by e.slug)
  from public.inscripciones i join public.equipos e on e.id = i.equipo_id
  where i.torneo_id = pg_temp.torneo()),
  'prueba-suizo-1:1 prueba-suizo-2:2 prueba-suizo-3:5 prueba-suizo-4:4 prueba-suizo-5:3',
  'Los lugares salen de la tabla');

select * from finish();
rollback;
