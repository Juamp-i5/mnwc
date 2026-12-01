begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos 1..4 en "copa" (eliminación directa, BO1); el
-- capitán del equipo n es 10 n + 1 y su semilla es n. El 2 es admin y el 1,
-- un usuario normal.
--   semifinales: 1-4 (p1) y 2-3 (p2) -> final (p3)
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0012-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-captura-' || n $$;

create function pg_temp.torneo() returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-captura-copa' $$;

create function pg_temp.part(n int) returns bigint language sql stable security definer as $$
  select pe.id from public.participantes_etapa pe
  join public.inscripciones i on i.id = pe.inscripcion_id
  where i.torneo_id = pg_temp.torneo() and i.equipo_id = pg_temp.equipo(n) $$;

create function pg_temp.p(n int) returns bigint language sql stable security definer as $$
  select id from public.partidos where torneo_id = pg_temp.torneo()
    and ronda = case when n = 3 then 2 else 1 end and posicion = case when n = 2 then 2 else 1 end $$;

create function pg_temp.partido(n int) returns text language sql stable security definer as $$
  select p.estado || ' ' || coalesce(a.semilla::text, '-') || ' ' || coalesce(b.semilla::text, '-')
    || ' ' || coalesce(g.semilla::text, '-')
  from public.partidos p
  left join public.participantes_etapa a on a.id = p.participante_a_id
  left join public.participantes_etapa b on b.id = p.participante_b_id
  left join public.participantes_etapa g on g.id = p.ganador_id
  where p.id = pg_temp.p(n) $$;

create function pg_temp.reportar(n int, p_capitan int, p_ganador int, p_captura text default null)
returns void language plpgsql as $$
declare
  v_partido public.partidos;
begin
  select * into v_partido from public.partidos where id = pg_temp.p(n);
  perform pg_temp.como(p_capitan);
  perform public.reportar_resultado(v_partido.id, pg_temp.part(p_ganador),
    case when v_partido.participante_a_id = pg_temp.part(p_ganador) then 1 else 0 end::smallint,
    case when v_partido.participante_a_id = pg_temp.part(p_ganador) then 0 else 1 end::smallint,
    false, p_captura);
  reset role;
end $$;

create function pg_temp.ruta(n int) returns text language sql stable as
$$ select pg_temp.p(n) || '/0b6c5d2a-1f3e-4c5b-9a7d-2e8f1c0b4a6d.png' $$;

-- Sube como el usuario n; devuelve el error si la política lo impide.
create function pg_temp.subir(p_usuario int, p_ruta text) returns void language plpgsql as $$
begin
  perform pg_temp.como(p_usuario);
  insert into storage.objects (bucket_id, name) values ('capturas', p_ruta);
  reset role;
end $$;

create function pg_temp.visibles(p_usuario int) returns bigint language plpgsql as $$
declare
  v_total bigint;
begin
  perform pg_temp.como(p_usuario);
  select count(*) into v_total from storage.objects where bucket_id = 'capturas';
  reset role;
  return v_total;
end $$;

create function pg_temp.corregir(n int, p_ganador int, p_motivo text default 'Captura nueva')
returns void language plpgsql as $$
declare
  v_partido public.partidos;
begin
  select * into v_partido from public.partidos where id = pg_temp.p(n);
  perform public.corregir_partido(v_partido.id, pg_temp.part(p_ganador), p_motivo, false,
    case when v_partido.participante_a_id = pg_temp.part(p_ganador) then 1 else 0 end::smallint,
    case when v_partido.participante_a_id = pg_temp.part(p_ganador) then 0 else 1 end::smallint);
end $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'cap' || n || '@prueba.test' from unnest(array[1, 2, 11, 21, 31, 41]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_cap' || n from unnest(array[1, 2, 11, 21, 31, 41]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba captura ' || n, 'prueba-captura-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario', pg_temp.u(n * 10 + 1)
from generate_series(1, 4) n;
insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
values ('Copa', 'prueba-captura-copa', 'eliminacion_directa', 'fijo', now() - interval '3 days',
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
-- Bucket capturas: sube el capitán de un partido abierto; leen sus capitanes
-- ---------------------------------------------------------------------------

select is((select public from storage.buckets where id = 'capturas'), false, 'El bucket es privado');
select lives_ok(format('select pg_temp.subir(11, %L)', pg_temp.ruta(1)),
  'El capitán sube a la carpeta de su partido');
select throws_ok(format('select pg_temp.subir(21, %L)', pg_temp.ruta(1)), '42501', null,
  'Un capitán de otro partido no');
select throws_ok(format('select pg_temp.subir(11, %L)', pg_temp.p(1) || '/captura.png'), '42501', null,
  'Con un nombre que no es un uuid tampoco');
select is(pg_temp.visibles(41), 1::bigint, 'El rival la ve');
select is(pg_temp.visibles(21), 0::bigint, 'Otro capitán no');
select is(pg_temp.visibles(1), 0::bigint, 'Un usuario normal tampoco');
select is(pg_temp.visibles(2), 1::bigint, 'El admin sí');

-- ---------------------------------------------------------------------------
-- Reportar con captura
-- ---------------------------------------------------------------------------

select throws_ok(format('select pg_temp.reportar(1, 11, 1, %L)', pg_temp.ruta(2)), '23514', null,
  'La captura es de la carpeta del partido');
select lives_ok(format('select pg_temp.reportar(1, 11, 1, %L)', pg_temp.ruta(1)),
  'El capitán reporta con su captura');
select is((select captura_ruta from public.reportes_partido where partido_id = pg_temp.p(1)),
  pg_temp.ruta(1), 'Queda en el reporte');
select pg_temp.reportar(1, 41, 1);
select pg_temp.reportar(2, 21, 2);
select pg_temp.reportar(2, 31, 2);
select throws_ok(format('select pg_temp.subir(11, %L)',
  pg_temp.p(1) || '/1b6c5d2a-1f3e-4c5b-9a7d-2e8f1c0b4a6d.png'), '42501', null,
  'Confirmado el partido, ya no se suben capturas');
select is(pg_temp.partido(3), 'listo 1 2 -', 'La final queda lista');

-- ---------------------------------------------------------------------------
-- Corregir: un admin, con motivo, mientras lo siguiente no se haya jugado
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select throws_ok($$select pg_temp.corregir(2, 3)$$, '42501', null, 'Un capitán no corrige');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.corregir(2, 3, null)$$, 'P0001', 'El motivo es obligatorio',
  'Corregir pide motivo');
select throws_ok($$select pg_temp.corregir(3, 1)$$, 'P0001',
  'Solo se corrige un partido confirmado', 'La final todavía no se juega');
select lives_ok($$select pg_temp.corregir(2, 3)$$, 'El admin corrige la semifinal');
reset role;
select is(pg_temp.partido(2), 'confirmado 2 3 3', 'Ahora gana el 3');
select is(pg_temp.partido(3), 'listo 1 3 -', 'Y el 3 ocupa su lugar en la final');
select is((select count(*) from privado.auditoria where accion = 'corregir_partido'
  and registro_id = pg_temp.p(2)::text), 1::bigint, 'Queda auditado');
select is((select count(*) from public.notificaciones
  where partido_id = pg_temp.p(2) and tipo = 'partido_resuelto'), 2::bigint,
  'Se avisa a los dos capitanes');

select pg_temp.reportar(3, 11, 1);
select pg_temp.como(2);
select throws_ok($$select pg_temp.corregir(2, 2)$$, 'P0001',
  'El partido siguiente ya se jugó o se reportó; no se puede corregir',
  'Con la final reportada ya no se corrige la semifinal');
reset role;

select * from finish();
rollback;
