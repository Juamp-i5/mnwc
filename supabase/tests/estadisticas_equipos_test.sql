begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos 1..4 en tres torneos de eliminación directa (BO1):
--   "fin": se juega entero. Gana el 1, finalista el 2; el 3 y el 4, terceros.
--   "curso": en curso, con un partido jugado (el 4 le gana al 1).
--   "cancelado": se juega un partido (el 3 le gana al 2) y se cancela: no cuenta.
-- El equipo 5 no juega. El capitán del equipo n es 10 n + 1; el 2 es admin.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0015-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-est-' || n $$;

create function pg_temp.torneo(p_slug text) returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-est-' || p_slug $$;

create function pg_temp.part(p_slug text, n int) returns bigint language sql stable security definer as $$
  select pe.id from public.participantes_etapa pe
  join public.inscripciones i on i.id = pe.inscripcion_id
  where i.torneo_id = pg_temp.torneo(p_slug) and i.equipo_id = pg_temp.equipo(n) $$;

create function pg_temp.jugar(p_slug text, x int, y int, p_ganador int) returns void
language plpgsql as $$
declare
  v_partido public.partidos;
  v_capitan int;
begin
  select * into v_partido from public.partidos
  where torneo_id = pg_temp.torneo(p_slug)
    and pg_temp.part(p_slug, x) in (participante_a_id, participante_b_id)
    and pg_temp.part(p_slug, y) in (participante_a_id, participante_b_id);
  foreach v_capitan in array array[x * 10 + 1, y * 10 + 1] loop
    perform pg_temp.como(v_capitan);
    perform public.reportar_resultado(v_partido.id, pg_temp.part(p_slug, p_ganador),
      case when v_partido.participante_a_id = pg_temp.part(p_slug, p_ganador) then 1 else 0 end::smallint,
      case when v_partido.participante_a_id = pg_temp.part(p_slug, p_ganador) then 0 else 1 end::smallint);
    reset role;
  end loop;
end $$;

create function pg_temp.iniciar(p_slug text) returns void language plpgsql as $$
begin
  perform pg_temp.como(2);
  perform public.iniciar_torneo(pg_temp.torneo(p_slug), jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 1,
    'participantes', (select jsonb_agg(jsonb_build_object('inscripcion_id', i.id, 'semilla', n))
      from generate_series(1, 4) n
      join public.inscripciones i
        on i.torneo_id = pg_temp.torneo(p_slug) and i.equipo_id = pg_temp.equipo(n)),
    'partidos', $j$[
      {"clave": 1, "ronda": 1, "posicion": 1, "a": 1, "b": 4, "ganador": 3, "lado_ganador": "a"},
      {"clave": 2, "ronda": 1, "posicion": 2, "a": 2, "b": 3, "ganador": 3, "lado_ganador": "b"},
      {"clave": 3, "ronda": 2, "posicion": 1}
    ]$j$::jsonb));
  reset role;
end $$;

-- "equipo jugadas ganadas perdidas %victorias campeonatos subcampeonatos terceros"
create function pg_temp.estadisticas() returns setof text language sql as $$
  select concat_ws(' ', right(slug, 1), jugadas, ganadas, perdidas, porcentaje_victorias,
    campeonatos, subcampeonatos, terceros)
  from public.estadisticas_equipos where slug like 'prueba-est-%' order by slug $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'est' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41, 51]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_est' || n from unnest(array[2, 11, 21, 31, 41, 51]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba est ' || n, 'prueba-est-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 5) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario', pg_temp.u(n * 10 + 1)
from generate_series(1, 5) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, bolsa_variable_pb, estado, publicado_en, creado_por)
select initcap(s), 'prueba-est-' || s, 'eliminacion_directa', 'fijo', now() - interval '3 days',
  now() - interval '2 hours', now() - interval '1 hour', 8, 4, 0, 'fija', 0, null,
  'publicado', now(), pg_temp.u(2)
from unnest(array['fin', 'curso', 'cancelado']) s;
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(s), pg_temp.equipo(n), pg_temp.u(n * 10 + 1)
from generate_series(1, 4) n cross join unnest(array['fin', 'curso', 'cancelado']) s;

select is_empty('select pg_temp.estadisticas()', 'Sin partidos jugados no hay estadísticas');

select pg_temp.iniciar('fin');
select pg_temp.jugar('fin', 1, 4, 1);
select pg_temp.jugar('fin', 2, 3, 2);
select pg_temp.jugar('fin', 1, 2, 1);
select pg_temp.como(2);
select public.finalizar_torneo(pg_temp.torneo('fin'));
reset role;

select pg_temp.iniciar('curso');
select pg_temp.jugar('curso', 1, 4, 4);

select pg_temp.iniciar('cancelado');
select pg_temp.jugar('cancelado', 2, 3, 3);
update public.torneos set estado = 'cancelado' where id = pg_temp.torneo('cancelado');

-- ---------------------------------------------------------------------------
-- Lo que se cuenta
-- ---------------------------------------------------------------------------

select results_eq('select pg_temp.estadisticas()', $$values
  ('1 3 2 1 66.7 1 0 0'),
  ('2 2 1 1 50.0 0 1 0'),
  ('3 1 0 1 0.0 0 0 1'),
  ('4 2 1 1 50.0 0 0 1')$$,
  'Series del torneo finalizado y del en curso, podios del finalizado; el cancelado no cuenta');

-- ---------------------------------------------------------------------------
-- Quién la ve
-- ---------------------------------------------------------------------------

select pg_temp.como();
select results_eq('select pg_temp.estadisticas()', $$values
  ('1 3 2 1 66.7 1 0 0'),
  ('2 2 1 1 50.0 0 1 0'),
  ('3 1 0 1 0.0 0 0 1'),
  ('4 2 1 1 50.0 0 0 1')$$,
  'Anónimo ve lo mismo');
reset role;
select pg_temp.como(51);
select is((select count(*) from public.estadisticas_equipos where slug like 'prueba-est-%'),
  4::bigint, 'Un usuario también');
reset role;

select is_empty($$
  select r.r, p.p from (values ('anon'), ('authenticated')) r (r)
  cross join (values ('insert'), ('update'), ('delete')) p (p)
  where has_table_privilege(r.r, 'public.estadisticas_equipos', p.p)
$$, 'Nadie escribe en la vista');

select * from finish();
rollback;
