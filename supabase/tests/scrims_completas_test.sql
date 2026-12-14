begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos 1, 2 y 3; el propietario del n es 10 n + 1.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0020-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-sc-' || n $$;

create function pg_temp.scrim(p_formato text) returns bigint language sql stable
security definer as $$
  select id from public.scrims
  where equipo_anfitrion_id = pg_temp.equipo(1) and formato = p_formato $$;

create function pg_temp.publicar(p_formato text, p_dias int, p_horas_fin int default null)
returns bigint language sql as $$
  select public.publicar_scrim(pg_temp.equipo(1), now() + make_interval(days => p_dias), p_formato,
    null, null, null,
    case when p_horas_fin is null then null
      else now() + make_interval(days => p_dias, hours => p_horas_fin) end) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'sc' || n || '@prueba.test' from unnest(array[11, 21, 31]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_sc' || n from unnest(array[11, 21, 31]) n;
select pg_temp.como(11);
select public.crear_equipo('Prueba sc 1', 'prueba-sc-1', 'titular', 'mid');
reset role;
select pg_temp.como(21);
select public.crear_equipo('Prueba sc 2', 'prueba-sc-2', 'titular', 'mid');
reset role;
select pg_temp.como(31);
select public.crear_equipo('Prueba sc 3', 'prueba-sc-3', 'titular', 'mid');
reset role;

-- ---------------------------------------------------------------------------
-- Formatos y franja
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select lives_ok($$select pg_temp.publicar('BO7', 2)$$, 'Mejor de 7');
select lives_ok($$select pg_temp.publicar('P3', 2, 1)$$, 'Tres partidas, de una franja de una hora');
select lives_ok($$select pg_temp.publicar('BO5', 3)$$, 'Otra scrim del mismo equipo');
select throws_ok($$select pg_temp.publicar('P8', 2)$$, '23514', null, 'Ocho partidas no');
select throws_ok($$select pg_temp.publicar('BO1', 2, -1)$$, '23514', null,
  'La franja termina después de empezar');
reset role;
select is((select fin_en - inicio_en from public.scrims where id = pg_temp.scrim('P3')),
  interval '1 hour', 'La franja dura una hora');

-- ---------------------------------------------------------------------------
-- Contrapropuesta
-- ---------------------------------------------------------------------------

select pg_temp.como(21);
select throws_ok(format('select public.aceptar_scrim(%s, %s, null, %L, null, %L)',
  pg_temp.scrim('BO7'), pg_temp.equipo(2), now() - interval '1 hour', 'BO3'), 'P0001',
  'La scrim debe empezar en el futuro', 'No se propone una hora pasada');
select lives_ok(format('select public.aceptar_scrim(%s, %s, null, %L, null, %L)',
  pg_temp.scrim('BO7'), pg_temp.equipo(2), now() + interval '5 days', 'BO3'),
  'Acepta proponiendo otro día y otro formato');
reset role;
select is((select estado || ' ' || formato || ' ' || propuesta_formato from public.scrims
  where id = pg_temp.scrim('BO7')), 'tomada BO7 BO3', 'Queda tomada con la propuesta aparte');

select pg_temp.como(11);
select lives_ok(format('select public.responder_scrim(%s, true)', pg_temp.scrim('BO7')),
  'El anfitrión acepta la propuesta');
reset role;
select is((select estado || ' ' || formato || ' ' || coalesce(propuesta_formato, '-')
  || ' ' || (inicio_en > now() + interval '4 days')::text
  from public.scrims where equipo_anfitrion_id = pg_temp.equipo(1) and formato = 'BO3'),
  'confirmada BO3 - true', 'Al confirmarla se aplica la propuesta');

select pg_temp.como(21);
select lives_ok(format('select public.aceptar_scrim(%s, %s, null, null, null, %L)',
  pg_temp.scrim('P3'), pg_temp.equipo(2), 'BO1'), 'Propone otro formato para la franja');
reset role;
select pg_temp.como(11);
select lives_ok(format('select public.responder_scrim(%s, false)', pg_temp.scrim('P3')),
  'El anfitrión rechaza la propuesta');
reset role;
select is((select estado || ' ' || formato || ' ' || coalesce(propuesta_formato, '-')
  from public.scrims where id = pg_temp.scrim('P3')),
  'disponible P3 -', 'Rechazada, vuelve como estaba y sin propuesta');

-- ---------------------------------------------------------------------------
-- Calificaciones
-- ---------------------------------------------------------------------------

create function pg_temp.jugada() returns bigint language sql stable security definer as $$
  select id from public.scrims
  where equipo_anfitrion_id = pg_temp.equipo(1) and estado = 'confirmada' $$;

create function pg_temp.calificar(n int, p_puntaje int) returns void language sql as $$
  select public.calificar_scrim(pg_temp.jugada(), pg_temp.equipo(n), p_puntaje::smallint, 'Buen rival') $$;

select pg_temp.como(21);
select throws_ok($$select pg_temp.calificar(2, 8)$$, 'P0001',
  'Solo se califica una scrim jugada', 'Antes de jugarla no');
reset role;
update public.scrims set estado = 'jugada' where id = pg_temp.jugada();
create or replace function pg_temp.jugada() returns bigint language sql stable security definer as $$
  select id from public.scrims
  where equipo_anfitrion_id = pg_temp.equipo(1) and estado = 'jugada' $$;

select pg_temp.como(21);
select throws_ok($$select pg_temp.calificar(2, 11)$$, '23514', null, 'Del 0 al 10');
select lives_ok($$select pg_temp.calificar(2, 8)$$, 'El rival califica al anfitrión');
select throws_ok($$select pg_temp.calificar(2, 9)$$, '23505', null, 'Una vez por scrim');
reset role;
select pg_temp.como(31);
select throws_ok($$select pg_temp.calificar(3, 10)$$, 'P0001',
  'Tu equipo no jugó esta scrim', 'Un tercero no califica');
reset role;
select pg_temp.como(11);
select lives_ok($$select pg_temp.calificar(1, 6)$$, 'El anfitrión califica al rival');
reset role;

select pg_temp.como();
select results_eq($$select equipo_id, promedio, resenas from public.calificaciones_equipos
  where equipo_id in (pg_temp.equipo(1), pg_temp.equipo(2)) order by equipo_id$$,
  format('values (%s::bigint, 8.0, 1::bigint), (%s::bigint, 6.0, 1::bigint)',
    pg_temp.equipo(1), pg_temp.equipo(2)),
  'Anónimo ve el promedio de cada equipo');
select is((select comentario from public.resenas_scrims
  where equipo_calificado_id = pg_temp.equipo(1)), 'Buen rival', 'Y las reseñas');
reset role;

-- Moderación: un admin oculta el comentario (decidido con Carlos, 12 dic 2026).
insert into auth.users (id, email) values (pg_temp.u(98), 'admin98@prueba.test');
insert into public.perfiles (id, nombre_usuario) values (pg_temp.u(98), 'prueba_sc_admin');
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(98), 'admin');
create function pg_temp.resena() returns bigint language sql stable security definer as $$
  select id from public.resenas_scrims where equipo_calificado_id = pg_temp.equipo(1) $$;

select pg_temp.como(21);
select throws_ok(format('select public.ocultar_comentario_resena(%s, %L)', pg_temp.resena(), 'x'),
  '42501', null, 'Un jugador no oculta comentarios');
reset role;
select pg_temp.como(98);
select throws_ok(format('select public.ocultar_comentario_resena(%s, %L)', pg_temp.resena(), ''),
  'P0001', 'El motivo es obligatorio', 'Sin motivo no');
select lives_ok(format('select public.ocultar_comentario_resena(%s, %L)', pg_temp.resena(),
  'Insulto'), 'Un admin oculta el comentario');
select throws_ok(format('select public.ocultar_comentario_resena(%s, %L)', pg_temp.resena(), 'x'),
  'P0001', 'La reseña no tiene comentario', 'Una vez');
reset role;
select pg_temp.como();
select is((select concat_ws(' ', coalesce(comentario, '-'), puntaje,
    (comentario_oculto_en is not null)::text) from public.resenas_scrims
  where id = pg_temp.resena()), '- 8 true', 'Ya no se ve; el puntaje se queda');
reset role;
select ok(not exists (select 1 from information_schema.columns
  where table_schema = 'public' and table_name = 'resenas_scrims' and column_name like '%oculto_por%'),
  'Quién la ocultó no es público');
select is((select concat_ws(' ', antes ->> 'comentario', motivo) from privado.auditoria
  where accion = 'ocultar_comentario' and registro_id = pg_temp.resena()::text),
  'Buen rival Insulto', 'El original queda en la auditoría');

select is_empty($$
  select r.r, p.p from (values ('anon'), ('authenticated')) r (r)
  cross join (values ('insert'), ('update'), ('delete')) p (p)
  where has_table_privilege(r.r, 'public.resenas_scrims', p.p)
$$, 'Nadie escribe directo en las reseñas');

select * from finish();
rollback;
