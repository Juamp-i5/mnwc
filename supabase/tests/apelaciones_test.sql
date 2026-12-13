begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Eliminación directa con 4 equipos: 1 contra 4 y 2 contra 3.
-- El 2 es admin; el propietario del equipo n es 10 n + 1.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0023-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-ap-' || n $$;

create function pg_temp.torneo() returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-ap' $$;

create function pg_temp.part(n int) returns bigint language sql stable security definer as $$
  select pe.id from public.participantes_etapa pe
  join public.inscripciones i on i.id = pe.inscripcion_id
  where i.torneo_id = pg_temp.torneo() and i.equipo_id = pg_temp.equipo(n) $$;

create function pg_temp.partido() returns bigint language sql stable security definer as $$
  select id from public.partidos
  where torneo_id = pg_temp.torneo()
    and pg_temp.part(1) in (participante_a_id, participante_b_id) $$;

create function pg_temp.apelar(p_tipo text, p_texto text) returns bigint language sql as
$$ select public.apelar_partido(pg_temp.partido(), p_tipo, p_texto) $$;

create function pg_temp.avisos(n int, p_tipo text) returns int language sql stable
security definer as $$
  select count(*)::int from public.notificaciones
  where perfil_id = pg_temp.u(n) and tipo = p_tipo $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'ap' || n || '@prueba.test' from unnest(array[2, 11, 21, 31, 41]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_ap' || n from unnest(array[2, 11, 21, 31, 41]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba ap ' || n, 'prueba-ap-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario',
  pg_temp.u(n * 10 + 1)
from generate_series(1, 4) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
values ('Copa ap', 'prueba-ap', 'eliminacion_directa', 'fijo', now() - interval '3 days',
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
-- Apelar
-- ---------------------------------------------------------------------------

select pg_temp.como(21);
select throws_ok($$select pg_temp.apelar('otro', 'No es mi partido pero apelo')$$, '42501', null,
  'Quien no juega el partido no apela');
reset role;

select pg_temp.como(11);
select throws_ok($$select pg_temp.apelar('resultado', 'Corto')$$, '23514', null,
  'La descripción tiene al menos 10 caracteres');
select throws_ok($$select pg_temp.apelar('trampa', 'El rival usó a otro jugador')$$, '23514', null,
  'El tipo es de la lista');
select lives_ok($$select pg_temp.apelar('otro', 'El rival jugó con un suplente no inscrito')$$,
  'El equipo 1 apela');
select throws_ok($$select pg_temp.apelar('resultado', 'Y además el marcador está mal')$$, '23505', null,
  'Una apelación abierta a la vez por equipo y partido');
reset role;
select is(pg_temp.avisos(2, 'partido_apelado'), 1, 'Se avisa a los admins');

-- ---------------------------------------------------------------------------
-- Quién la ve
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select is((select count(*)::int from public.apelaciones), 1, 'Quien apeló la ve');
reset role;
select pg_temp.como(41);
select is((select count(*)::int from public.apelaciones), 1, 'El rival también');
reset role;
select pg_temp.como(21);
select is((select count(*)::int from public.apelaciones), 0, 'Otro equipo no');
reset role;
select pg_temp.como();
select throws_ok('select count(*) from public.apelaciones', '42501', null, 'Anónimo tampoco');
reset role;

-- ---------------------------------------------------------------------------
-- Resolver
-- ---------------------------------------------------------------------------

create function pg_temp.apelacion() returns bigint language sql stable security definer as
$$ select id from public.apelaciones where partido_id = pg_temp.partido() order by id desc limit 1 $$;

select pg_temp.como(11);
select throws_ok(format('select public.resolver_apelacion(%s, true, %L)', pg_temp.apelacion(),
  'Me la acepto'), '42501', null, 'Un jugador no resuelve');
reset role;

select pg_temp.como(2);
select throws_ok(format('select public.resolver_apelacion(%s, true, %L)', pg_temp.apelacion(),
  '  '), 'P0001', 'Escribe la respuesta', 'La respuesta es obligatoria');
select lives_ok(format('select public.resolver_apelacion(%s, false, %L)', pg_temp.apelacion(),
  'El suplente sí estaba inscrito.'), 'El admin la rechaza con su respuesta');
select throws_ok(format('select public.resolver_apelacion(%s, true, %L)', pg_temp.apelacion(),
  'Otra vez'), 'P0001', 'La apelación ya está resuelta', 'No se resuelve dos veces');
reset role;

select is((select estado || ' ' || respuesta from public.apelaciones where id = pg_temp.apelacion()),
  'rechazada El suplente sí estaba inscrito.', 'Queda rechazada con la respuesta');
select is(pg_temp.avisos(11, 'partido_apelacion_resuelta'), 1, 'Se avisa a quien apeló');
select is((select count(*)::int from privado.auditoria
  where accion = 'resolver_apelacion' and registro_id = pg_temp.apelacion()::text), 1,
  'Queda en la auditoría');

select pg_temp.como(11);
select lives_ok($$select pg_temp.apelar('resultado', 'Ahora sí: el marcador está mal')$$,
  'Resuelta la anterior, puede apelar otra vez');
reset role;

-- ---------------------------------------------------------------------------
-- Solo mientras el torneo está en curso (issue #65): lo exige bloquear_partido.
-- El equipo 4 no ha apelado.
-- ---------------------------------------------------------------------------

update public.torneos set estado = 'finalizado' where id = pg_temp.torneo();
select pg_temp.como(41);
select throws_ok($$select pg_temp.apelar('resultado', 'El torneo ya terminó y apelo igual')$$,
  'P0001', 'El torneo no está en curso',
  'No se apela un partido de un torneo terminado');
reset role;

update public.torneos set estado = 'cancelado' where id = pg_temp.torneo();
select pg_temp.como(41);
select throws_ok($$select pg_temp.apelar('resultado', 'El torneo se canceló y apelo igual')$$,
  'P0001', 'El torneo no está en curso',
  'Ni de uno cancelado');
reset role;

update public.torneos set estado = 'en_curso' where id = pg_temp.torneo();
select pg_temp.como(41);
select lives_ok($$select pg_temp.apelar('resultado', 'El marcador quedó al revés')$$,
  'En curso, el equipo 4 sí apela');
reset role;

select * from finish();
rollback;
