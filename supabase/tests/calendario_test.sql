begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipo 1: propietario 11 y titular 2 (sin cargo).
-- Equipo 2: propietario 21. El 5 no está en ningún equipo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0026-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-ca-' || n $$;

create function pg_temp.crear(p_titulo text, p_inicio interval, p_fin interval)
returns bigint language sql as $$
  select public.crear_evento_equipo(pg_temp.equipo(1), p_titulo, now() + p_inicio, now() + p_fin,
    'Revisamos la última scrim') $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'ca' || n || '@prueba.test' from unnest(array[2, 5, 11, 21]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_ca' || n from unnest(array[2, 5, 11, 21]) n;
select pg_temp.como(11);
select public.crear_equipo('Prueba ca 1', 'prueba-ca-1', 'titular', 'mid');
select public.invitar_jugador(pg_temp.equipo(1), pg_temp.u(2), 'titular', 'top');
reset role;
select pg_temp.como(2);
select public.responder_invitacion(
  (select id from public.invitaciones_equipos where perfil_id = pg_temp.u(2)), true);
reset role;
select pg_temp.como(21);
select public.crear_equipo('Prueba ca 2', 'prueba-ca-2', 'titular', 'mid');
reset role;

-- ---------------------------------------------------------------------------
-- Eventos del equipo
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok($$select pg_temp.crear('Entrenamiento', '1 day', '1 day 2 hours')$$, '42501', null,
  'Un titular sin cargo no crea eventos');
reset role;
select pg_temp.como(21);
select throws_ok($$select pg_temp.crear('Entrenamiento', '1 day', '1 day 2 hours')$$, '42501', null,
  'Otro equipo no crea eventos en este');
reset role;

select pg_temp.como(11);
select lives_ok($$select pg_temp.crear('Entrenamiento', '1 day', '1 day 2 hours')$$,
  'El propietario crea un evento');
select throws_ok($$select pg_temp.crear('Ya pasó', '-3 hours', '-1 hour')$$, 'P0001',
  'El evento ya terminó', 'No se crean eventos que ya terminaron');
select throws_ok($$select pg_temp.crear('Al revés', '2 days', '1 day')$$, '23514', null,
  'El fin va después del inicio');
select throws_ok($$select pg_temp.crear('Maratón', '1 day', '1 day 13 hours')$$, '23514', null,
  'Un evento dura hasta 12 horas');
select throws_ok($$select pg_temp.crear('   ', '1 day', '1 day 1 hour')$$, '23514', null,
  'El título no va vacío');
reset role;

select pg_temp.como(2);
select is((select titulo from public.eventos_equipos where equipo_id = pg_temp.equipo(1)),
  'Entrenamiento', 'Un miembro sin cargo ve los eventos de su equipo');
select throws_ok(format('select public.borrar_evento_equipo(%s)',
  (select id from public.eventos_equipos where equipo_id = pg_temp.equipo(1))), '42501', null,
  'Pero no los borra');
reset role;

select id as evento from public.eventos_equipos where equipo_id = pg_temp.equipo(1) \gset
select pg_temp.como(21);
select is_empty($$select 1 from public.eventos_equipos$$, 'Otro equipo no ve los eventos');
select throws_ok(format('select public.editar_evento_equipo(%s, %L, now() + interval %L, now() + interval %L)',
  :evento, 'Mío', '1 day', '1 day 1 hour'), '42501', null,
  'Ni los edita aunque sepa su número');
reset role;
select pg_temp.como(5);
select is_empty($$select 1 from public.eventos_equipos$$, 'Quien no tiene equipo no ve eventos');
reset role;
select pg_temp.como();
select throws_ok($$select 1 from public.eventos_equipos$$, '42501', null,
  'Anónimo no lee eventos');
reset role;

select pg_temp.como(11);
select lives_ok(format('select public.editar_evento_equipo(%s, %L, now() + interval %L, now() + interval %L, null)',
  (select id from public.eventos_equipos where equipo_id = pg_temp.equipo(1)), 'Revisión de VODs',
  '2 days', '2 days 1 hour'), 'El propietario lo edita');
select is((select titulo || ' ' || coalesce(nota, '-') from public.eventos_equipos
  where equipo_id = pg_temp.equipo(1)), 'Revisión de VODs -', 'Quedan los cambios y la nota vacía');
select lives_ok(format('select public.borrar_evento_equipo(%s)',
  (select id from public.eventos_equipos where equipo_id = pg_temp.equipo(1))),
  'El propietario lo borra');
select is_empty($$select 1 from public.eventos_equipos$$, 'Ya no está');
reset role;

-- Quien sale del equipo deja de ver sus eventos.
select pg_temp.como(11);
select pg_temp.crear('Entrenamiento', '1 day', '1 day 2 hours');
reset role;
select pg_temp.como(2);
select public.salir_equipo(pg_temp.equipo(1));
select is_empty($$select 1 from public.eventos_equipos$$, 'Al salir del equipo ya no los ve');
reset role;

-- ---------------------------------------------------------------------------
-- Scrims del equipo para su calendario
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select public.invitar_jugador(pg_temp.equipo(1), pg_temp.u(5), 'titular', 'jungla');
reset role;
select pg_temp.como(5);
select public.responder_invitacion(
  (select id from public.invitaciones_equipos where perfil_id = pg_temp.u(5)), true);
reset role;

insert into public.scrims (equipo_anfitrion_id, equipo_rival_id, inicio_en, formato, servidor,
  estado, creado_por)
values (pg_temp.equipo(2), pg_temp.equipo(1), now() + interval '1 day', 'BO3', 'LAN', 'confirmada',
  pg_temp.u(21));

select pg_temp.como(5);
select is((select count(*)::int from public.scrims where equipo_rival_id = pg_temp.equipo(1)), 1,
  'Un miembro sin cargo ve la scrim confirmada de su equipo');
select is_empty(format('select 1 from public.contacto_scrim(%s)',
  (select id from public.scrims where equipo_rival_id = pg_temp.equipo(1))),
  'Pero no el contacto del rival');
reset role;
select pg_temp.como(2);
select is_empty($$select 1 from public.scrims where estado = 'confirmada'$$,
  'Quien salió del equipo ya no la ve');
reset role;

select * from finish();
rollback;
