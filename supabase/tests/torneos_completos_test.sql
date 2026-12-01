begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Torneo de eliminación directa con 4 equipos; el 2 es admin
-- y el 11 propietario del equipo 1.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0021-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-tc-' || n $$;

create function pg_temp.torneo() returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-tc' $$;

create function pg_temp.partido() returns bigint language sql stable security definer as
$$ select min(id) from public.partidos where torneo_id = pg_temp.torneo() $$;

create function pg_temp.datos(p_fin text) returns jsonb language sql stable security definer as $$
  select to_jsonb(t) - 'id' || jsonb_build_object('fin_en', p_fin)
  from public.torneos t where t.id = pg_temp.torneo() $$;

create function pg_temp.ruta() returns text language sql stable security definer as
$$ select pg_temp.torneo() || '/0b6c5d2a-1f3e-4c5b-9a7d-2e8f1c0b4a6d.png' $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'tc' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_tc' || n from unnest(array[2, 11, 21, 31, 41]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba tc ' || n, 'prueba-tc-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario',
  pg_temp.u(n * 10 + 1)
from generate_series(1, 4) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
values ('Copa tc', 'prueba-tc', 'eliminacion_directa', 'fijo', now() - interval '3 days',
  now() - interval '2 hours', now() - interval '1 hour', 8, 4, 0, 'fija', 0,
  'publicado', now(), pg_temp.u(2));
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
values (pg_temp.torneo(), 1, 10000, pg_temp.u(2));
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(), pg_temp.equipo(n), pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;

-- ---------------------------------------------------------------------------
-- Fecha de fin
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok(format('select public.editar_torneo(%s, %L)', pg_temp.torneo(),
  pg_temp.datos((now() - interval '2 hours')::text)), '23514', null,
  'El torneo termina después de empezar');
select lives_ok(format('select public.editar_torneo(%s, %L)', pg_temp.torneo(),
  pg_temp.datos((now() + interval '7 days')::text)), 'El admin pone la fecha de fin');
reset role;
select ok((select fin_en > inicio_en from public.torneos where id = pg_temp.torneo()),
  'Queda guardada');

-- ---------------------------------------------------------------------------
-- Portada
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)',
  'portadas', pg_temp.ruta()), '42501', null, 'Un jugador no sube portadas');
select throws_ok(format('select public.actualizar_portada_torneo(%s, %L)', pg_temp.torneo(),
  pg_temp.ruta()), '42501', null, 'Ni la cambia');
reset role;
select pg_temp.como(2);
select throws_ok(format('select public.actualizar_portada_torneo(%s, %L)', pg_temp.torneo(),
  pg_temp.ruta()), 'P0001', 'La imagen no existe', 'Sin subirla no se guarda');
insert into storage.objects (bucket_id, name) values ('portadas', pg_temp.ruta());
select lives_ok(format('select public.actualizar_portada_torneo(%s, %L)', pg_temp.torneo(),
  pg_temp.ruta()), 'El admin pone la portada');
select throws_ok(format('select public.actualizar_portada_torneo(%s, %L)', pg_temp.torneo(),
  '999/0b6c5d2a-1f3e-4c5b-9a7d-2e8f1c0b4a6d.png'), 'P0001', 'La imagen no existe',
  'La de otra carpeta no');
reset role;
select is((select portada_ruta from public.torneos where id = pg_temp.torneo()), pg_temp.ruta(),
  'La portada queda en el torneo');

-- ---------------------------------------------------------------------------
-- Calendario de partidos
-- ---------------------------------------------------------------------------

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

select pg_temp.como(11);
select throws_ok(format('select public.programar_partido(%s, %L)', pg_temp.partido(),
  now() + interval '1 day'), '42501', null, 'Un jugador no programa partidos');
reset role;

-- Sin programar, el plazo cuenta desde que el partido está listo.
select ok((select public.reportar_antes_de(p) < now() + interval '2 hours'
  from public.partidos p where p.id = pg_temp.partido()), 'Sin hora, el plazo es el de siempre');

select pg_temp.como(2);
select lives_ok(format('select public.programar_partido(%s, %L)', pg_temp.partido(),
  now() + interval '1 day'), 'El admin lo programa para mañana');
reset role;
select ok((select programado_en > now() + interval '23 hours' from public.partidos
  where id = pg_temp.partido()), 'Queda la hora');
select ok((select public.reportar_antes_de(p) > now() + interval '1 day'
  from public.partidos p where p.id = pg_temp.partido()),
  'El plazo para reportar cuenta desde la hora programada');
select is((select count(*)::int from privado.auditoria
  where accion = 'programar_partido' and registro_id = pg_temp.partido()::text), 1,
  'Queda en la auditoría');

select pg_temp.como();
select ok((select programado_en is not null from public.partidos where id = pg_temp.partido()),
  'Anónimo ve el calendario');
reset role;

select pg_temp.como(2);
select lives_ok(format('select public.programar_partido(%s, null)', pg_temp.partido()),
  'Se puede quitar la hora');
reset role;

select * from finish();
rollback;
