begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos 1..6 inscritos en "copa" (play-ins, BO1); el
-- capitán del equipo n es 10 n + 1 y su semilla es n. El 2 es admin.
-- Con 6 equipos la llave principal es de 4: 1 y 2 entran directo y 3..6
-- juegan play-ins (3-6 y 4-5). "justo" tiene 4 equipos: no hacen falta.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0011-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-playin-' || n $$;

create function pg_temp.torneo(p_slug text default 'copa') returns bigint
language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-playin-' || p_slug $$;

create function pg_temp.etapa(p_numero int) returns bigint
language sql stable security definer as $$
  select id from public.etapas where torneo_id = pg_temp.torneo() and numero = p_numero $$;

create function pg_temp.inscripcion(n int, p_slug text default 'copa') returns bigint
language sql stable security definer as $$
  select id from public.inscripciones
  where torneo_id = pg_temp.torneo(p_slug) and equipo_id = pg_temp.equipo(n) $$;

create function pg_temp.part(n int, p_numero int) returns bigint
language sql stable security definer as $$
  select id from public.participantes_etapa
  where etapa_id = pg_temp.etapa(p_numero) and inscripcion_id = pg_temp.inscripcion(n) $$;

create function pg_temp.jugar(x int, y int, p_ganador int, p_numero int) returns void
language plpgsql as $$
declare
  v_partido public.partidos;
  v_capitan int;
begin
  select * into v_partido from public.partidos
  where etapa_id = pg_temp.etapa(p_numero)
    and pg_temp.part(x, p_numero) in (participante_a_id, participante_b_id)
    and pg_temp.part(y, p_numero) in (participante_a_id, participante_b_id);
  foreach v_capitan in array array[x * 10 + 1, y * 10 + 1] loop
    perform pg_temp.como(v_capitan);
    perform public.reportar_resultado(v_partido.id, pg_temp.part(p_ganador, p_numero),
      case when v_partido.participante_a_id = pg_temp.part(p_ganador, p_numero) then 1 else 0 end::smallint,
      case when v_partido.participante_a_id = pg_temp.part(p_ganador, p_numero) then 0 else 1 end::smallint,
      false);
    reset role;
  end loop;
end $$;

-- Play-ins con esos equipos, en orden de semilla: la mejor contra la peor.
create function pg_temp.playins(p_equipos int[], p_slug text default 'copa') returns jsonb
language sql stable security definer as $$
  select jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 1,
    'participantes', (
      select jsonb_agg(jsonb_build_object('inscripcion_id', pg_temp.inscripcion(n, p_slug),
        'semilla', i))
      from unnest(p_equipos) with ordinality x (n, i)),
    'partidos', (
      select jsonb_agg(jsonb_build_object('clave', i, 'ronda', 1, 'posicion', i,
        'a', i, 'b', cardinality(p_equipos) + 1 - i))
      from generate_series(1, cardinality(p_equipos) / 2) i)) $$;

-- Llave de 4 con los equipos en ese orden de semilla.
create function pg_temp.llave(p_equipos int[]) returns jsonb
language sql stable security definer as $$
  select jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 1,
    'participantes', (
      select jsonb_agg(jsonb_build_object('inscripcion_id', pg_temp.inscripcion(n), 'semilla', i))
      from unnest(p_equipos) with ordinality x (n, i)),
    'partidos', $j$[
      {"clave": 1, "ronda": 1, "posicion": 1, "a": 1, "b": 4, "ganador": 3, "lado_ganador": "a"},
      {"clave": 2, "ronda": 1, "posicion": 2, "a": 2, "b": 3, "ganador": 3, "lado_ganador": "b"},
      {"clave": 3, "ronda": 2, "posicion": 1}
    ]$j$::jsonb) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'pin' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41, 51, 61]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_pin' || n from unnest(array[2, 11, 21, 31, 41, 51, 61]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba playin ' || n, 'prueba-playin-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 6) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario', pg_temp.u(n * 10 + 1)
from generate_series(1, 6) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
select 'Play-ins ' || s, 'prueba-playin-' || s, 'play_ins', 'fijo', now() - interval '3 days',
  now() - interval '2 hours', now() - interval '1 hour', 8, 4, 0, 'fija', 0,
  'publicado', now(), pg_temp.u(2)
from unnest(array['copa', 'justo']) s;
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
select pg_temp.torneo(s), 1, 10000, pg_temp.u(2) from unnest(array['copa', 'justo']) s;
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(), pg_temp.equipo(n), pg_temp.u(n * 10 + 1) from generate_series(1, 6) n;
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo('justo'), pg_temp.equipo(n), pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;

-- ---------------------------------------------------------------------------
-- Iniciar: solo juegan los que no caben en la llave principal
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok($$select public.iniciar_torneo(pg_temp.torneo('justo'),
    pg_temp.playins(array[3, 4], 'justo'))$$, 'P0001',
  'Con 4 equipos la llave queda completa; no hacen falta play-ins', 'Con potencia de 2 no hay play-ins');
select throws_ok($$select public.iniciar_torneo(pg_temp.torneo(), pg_temp.playins(array[5, 6]))$$,
  'P0001', 'Con 6 equipos juegan 4 los play-ins', 'Juegan los que no caben');
select lives_ok($$select public.iniciar_torneo(pg_temp.torneo(), pg_temp.playins(array[3, 4, 5, 6]))$$,
  'El admin inicia los play-ins');
reset role;
select results_eq($$select numero, tipo, estado from public.etapas
  where torneo_id = pg_temp.torneo()$$,
  $$values (1::smallint, 'eliminacion_directa'::text, 'en_curso'::text)$$,
  'Una etapa de play-ins');
select is((select count(*) from public.partidos
  where etapa_id = pg_temp.etapa(1) and estado = 'listo'), 2::bigint, 'Dos partidos listos');

-- ---------------------------------------------------------------------------
-- Cerrar los play-ins: los ganadores y los que entran directo
-- ---------------------------------------------------------------------------

select pg_temp.jugar(3, 6, 3, 1);
select pg_temp.como(2);
select throws_ok($$select public.cerrar_etapa(pg_temp.etapa(1), pg_temp.llave(array[1, 2, 3, 5]))$$,
  'P0001', 'Faltan partidos por confirmar', 'Con un play-in pendiente no se cierra');
reset role;
select pg_temp.jugar(4, 5, 5, 1);

select pg_temp.como(2);
select throws_ok($$select public.cerrar_etapa(pg_temp.etapa(1), pg_temp.llave(array[1, 2, 3, 4]))$$,
  'P0001', 'La siembra debe incluir a cada equipo clasificado una vez', 'Un perdedor no pasa');
select lives_ok($$select public.cerrar_etapa(pg_temp.etapa(1), pg_temp.llave(array[1, 2, 3, 5]))$$,
  'El admin cierra los play-ins');
reset role;
select is((select count(*) from public.partidos
  where etapa_id = pg_temp.etapa(2) and estado = 'listo'), 2::bigint,
  'La llave principal empieza con sus semifinales');

select pg_temp.jugar(1, 5, 1, 2);
select pg_temp.jugar(2, 3, 3, 2);
select pg_temp.jugar(1, 3, 1, 2);
select pg_temp.como(2);
select lives_ok(format('select public.finalizar_torneo(%s)', pg_temp.torneo()), 'Finaliza');
reset role;
select is((select string_agg(e.slug || ':' || i.lugar, ' ' order by e.slug)
  from public.inscripciones i join public.equipos e on e.id = i.equipo_id
  where i.torneo_id = pg_temp.torneo()),
  'prueba-playin-1:1 prueba-playin-2:3 prueba-playin-3:2 prueba-playin-4:5 prueba-playin-5:3 prueba-playin-6:5',
  'Los que perdieron en play-ins quedan después de los de la llave');

select * from finish();
rollback;
