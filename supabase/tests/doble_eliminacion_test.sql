begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Dos torneos de doble eliminación (BO1, gran final con
-- reinicio): "cuatro" con los equipos 1..4 y "tres" con 1..3. El capitán del
-- equipo n es 10 n + 1 y su semilla es n. El 2 es admin.
--
-- Llave de 4 (claves):
--   ganadores: 1 (1-4), 2 (2-3) -> 3 (final de ganadores)
--   perdedores: 4 (perdedores de 1 y 2) -> 5 (final de perdedores, contra el
--   perdedor de 3)
--   gran final: 6 (ganador de 3 contra ganador de 5) -> 7 (reinicio)
-- Con 3 equipos la 1 es un bye y la 4 recibe a un solo equipo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0009-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-doble-' || n $$;

create function pg_temp.torneo(p_slug text) returns bigint
language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-doble-' || p_slug $$;

create function pg_temp.inscripcion(p_slug text, n int) returns bigint
language sql stable security definer as $$
  select id from public.inscripciones
  where torneo_id = pg_temp.torneo(p_slug) and equipo_id = pg_temp.equipo(n) $$;

create function pg_temp.part(p_slug text, n int) returns bigint
language sql stable security definer as $$
  select id from public.participantes_etapa
  where inscripcion_id = pg_temp.inscripcion(p_slug, n) $$;

-- Partido por llave y ronda (todas tienen un partido salvo la 1.ª de ganadores).
create function pg_temp.p(p_slug text, p_llave text, p_ronda int, p_posicion int default 1)
returns bigint language sql stable security definer as $$
  select id from public.partidos
  where torneo_id = pg_temp.torneo(p_slug) and llave = p_llave
    and ronda = p_ronda and posicion = p_posicion $$;

-- Estado y equipos por número.
create function pg_temp.partido(p_id bigint) returns text
language sql stable security definer as $$
  select p.estado || ' ' || coalesce(a.semilla::text, '-') || ' '
    || coalesce(b.semilla::text, '-') || ' ' || coalesce(g.semilla::text, '-')
  from public.partidos p
  left join public.participantes_etapa a on a.id = p.participante_a_id
  left join public.participantes_etapa b on b.id = p.participante_b_id
  left join public.participantes_etapa g on g.id = p.ganador_id
  where p.id = p_id $$;

create function pg_temp.jugar(p_slug text, p_id bigint, p_ganador int) returns void
language plpgsql as $$
declare
  v_partido public.partidos;
  v_capitan int;
begin
  select * into v_partido from public.partidos where id = p_id;
  for v_capitan in
    select pe.semilla * 10 + 1 from public.participantes_etapa pe
    where pe.id in (v_partido.participante_a_id, v_partido.participante_b_id)
  loop
    perform pg_temp.como(v_capitan);
    perform public.reportar_resultado(p_id, pg_temp.part(p_slug, p_ganador),
      case when v_partido.participante_a_id = pg_temp.part(p_slug, p_ganador) then 1 else 0 end::smallint,
      case when v_partido.participante_a_id = pg_temp.part(p_slug, p_ganador) then 0 else 1 end::smallint,
      false);
    reset role;
  end loop;
end $$;

create function pg_temp.llave(p_slug text, p_equipos int) returns jsonb
language sql stable security definer as $$
  select jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 1, 'gran_final_reinicio', true,
    'participantes', (
      select jsonb_agg(jsonb_build_object('inscripcion_id', pg_temp.inscripcion(p_slug, n),
        'semilla', n))
      from generate_series(1, p_equipos) n),
    'partidos', replace($j$[
      {"clave": 1, "llave": "principal", "ronda": 1, "posicion": 1, "a": 1, "b": CUATRO, "ganador": 3, "lado_ganador": "a", "perdedor": 4, "lado_perdedor": "a"},
      {"clave": 2, "llave": "principal", "ronda": 1, "posicion": 2, "a": 2, "b": 3, "ganador": 3, "lado_ganador": "b", "perdedor": 4, "lado_perdedor": "b"},
      {"clave": 3, "llave": "principal", "ronda": 2, "posicion": 1, "ganador": 6, "lado_ganador": "a", "perdedor": 5, "lado_perdedor": "b"},
      {"clave": 4, "llave": "perdedores", "ronda": 1, "posicion": 1, "ganador": 5, "lado_ganador": "a"},
      {"clave": 5, "llave": "perdedores", "ronda": 2, "posicion": 1, "ganador": 6, "lado_ganador": "b"},
      {"clave": 6, "llave": "gran_final", "ronda": 1, "posicion": 1, "ganador": 7, "lado_ganador": "a", "perdedor": 7, "lado_perdedor": "b"},
      {"clave": 7, "llave": "gran_final", "ronda": 2, "posicion": 1}
    ]$j$, 'CUATRO', case when p_equipos = 4 then '4' else 'null' end)::jsonb) $$;

create function pg_temp.lugares(p_slug text) returns text
language sql stable security definer as $$
  select string_agg(pe.semilla || ':' || i.lugar, ' ' order by pe.semilla)
  from public.inscripciones i
  join public.participantes_etapa pe on pe.inscripcion_id = i.id
  where i.torneo_id = pg_temp.torneo(p_slug) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'dob' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_dob' || n from unnest(array[2, 11, 21, 31, 41]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba doble ' || n, 'prueba-doble-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario', pg_temp.u(n * 10 + 1)
from generate_series(1, 4) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
select 'Doble ' || s, 'prueba-doble-' || s, 'doble_eliminacion', 'fijo', now() - interval '3 days',
  now() - interval '2 hours', now() - interval '1 hour', 8, m, 0, 'fija', 0,
  'publicado', now(), pg_temp.u(2)
from (values ('cuatro', 4), ('tres', 4)) x (s, m);
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
select pg_temp.torneo(s), 1, 10000, pg_temp.u(2) from unnest(array['cuatro', 'tres']) s;
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo('cuatro'), pg_temp.equipo(n), pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo('tres'), pg_temp.equipo(n), pg_temp.u(n * 10 + 1) from generate_series(1, 3) n;

-- ---------------------------------------------------------------------------
-- Cuatro equipos: gana el de ganadores la gran final y el reinicio queda vacío
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok($$select public.iniciar_torneo(pg_temp.torneo('cuatro'),
    pg_temp.llave('cuatro', 4) - 'gran_final_reinicio')$$, '23514', null,
  'La doble eliminación dice si hay reinicio');
select lives_ok($$select public.iniciar_torneo(pg_temp.torneo('cuatro'), pg_temp.llave('cuatro', 4))$$,
  'El admin inicia la doble eliminación');
reset role;
select is((select gran_final_reinicio from public.etapas where torneo_id = pg_temp.torneo('cuatro')),
  true, 'Con reinicio');

select pg_temp.jugar('cuatro', pg_temp.p('cuatro', 'principal', 1, 1), 1);
select pg_temp.jugar('cuatro', pg_temp.p('cuatro', 'principal', 1, 2), 2);
select is(pg_temp.partido(pg_temp.p('cuatro', 'perdedores', 1)), 'listo 4 3 -',
  'Los perdedores de la primera ronda bajan a perdedores');
select pg_temp.jugar('cuatro', pg_temp.p('cuatro', 'principal', 2), 1);
select is(pg_temp.partido(pg_temp.p('cuatro', 'perdedores', 2)), 'pendiente - 2 -',
  'El perdedor de la final de ganadores espera en la final de perdedores');
select pg_temp.jugar('cuatro', pg_temp.p('cuatro', 'perdedores', 1), 3);
select pg_temp.jugar('cuatro', pg_temp.p('cuatro', 'perdedores', 2), 2);
select is(pg_temp.partido(pg_temp.p('cuatro', 'gran_final', 1)), 'listo 1 2 -',
  'La gran final: el de ganadores contra el de perdedores');
select pg_temp.jugar('cuatro', pg_temp.p('cuatro', 'gran_final', 1), 1);
select is(pg_temp.partido(pg_temp.p('cuatro', 'gran_final', 2)), 'vacio - - -',
  'Si gana el de ganadores, el reinicio no se juega');

select pg_temp.como(2);
select lives_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo('cuatro')),
  'Con el reinicio vacío, se finaliza');
reset role;
select is(pg_temp.lugares('cuatro'), '1:1 2:2 3:3 4:4', 'Lugares por la última derrota');

-- ---------------------------------------------------------------------------
-- Tres equipos: bye en ganadores, bye en perdedores y reinicio
-- ---------------------------------------------------------------------------

-- Riot pide 4 equipos (torneos_equipos_ck); solo en esta prueba, que se
-- deshace al final, se quita para probar una llave de 3.
alter table public.torneos drop constraint torneos_equipos_ck;
update public.torneos set minimo_equipos = 3 where id = pg_temp.torneo('tres');

select pg_temp.como(2);
select lives_ok($$select public.iniciar_torneo(pg_temp.torneo('tres'), pg_temp.llave('tres', 3))$$,
  'Con 3 equipos también');
reset role;
select is(pg_temp.partido(pg_temp.p('tres', 'principal', 1, 1)), 'bye 1 - 1', 'La semilla 1 pasa sin jugar');
select is(pg_temp.partido(pg_temp.p('tres', 'perdedores', 1)), 'pendiente - - -',
  'Perdedores espera al perdedor de 2 contra 3');

select pg_temp.jugar('tres', pg_temp.p('tres', 'principal', 1, 2), 2);
select is(pg_temp.partido(pg_temp.p('tres', 'perdedores', 1)), 'bye - 3 3',
  'Sin rival en perdedores, el 3 pasa sin jugar');
select is(pg_temp.partido(pg_temp.p('tres', 'perdedores', 2)), 'pendiente 3 - -',
  'Y espera al perdedor de la final de ganadores');

select pg_temp.jugar('tres', pg_temp.p('tres', 'principal', 2), 2);
select pg_temp.jugar('tres', pg_temp.p('tres', 'perdedores', 2), 1);
select pg_temp.jugar('tres', pg_temp.p('tres', 'gran_final', 1), 1);
select is(pg_temp.partido(pg_temp.p('tres', 'gran_final', 2)), 'listo 1 2 -',
  'Si gana el de perdedores, se juega el reinicio');

select pg_temp.como(2);
select throws_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo('tres')), 'P0001',
  'Faltan partidos por confirmar', 'Con el reinicio pendiente no se finaliza');
reset role;
select pg_temp.jugar('tres', pg_temp.p('tres', 'gran_final', 2), 1);
select pg_temp.como(2);
select lives_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo('tres')),
  'Jugado el reinicio, se finaliza');
reset role;
select is(pg_temp.lugares('tres'), '1:1 2:2 3:3', 'El campeón es el que ganó el reinicio');

select * from finish();
rollback;
