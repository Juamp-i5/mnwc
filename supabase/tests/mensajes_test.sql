begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipo 1: propietario 11 y titular 2. Equipo 2: propietario
-- 21. El 5, el 6 y el 7 no tienen equipo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0029-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-me-' || n $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'me' || n || '@prueba.test' from unnest(array[2, 5, 6, 7, 11, 21]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_me' || n from unnest(array[2, 5, 6, 7, 11, 21]) n;
select pg_temp.como(11);
select public.crear_equipo('Prueba me 1', 'prueba-me-1', 'titular', 'mid');
select public.invitar_jugador(pg_temp.equipo(1), pg_temp.u(2), 'titular', 'top');
reset role;
select pg_temp.como(2);
select public.responder_invitacion(
  (select id from public.invitaciones_equipos where perfil_id = pg_temp.u(2)), true);
reset role;
select pg_temp.como(21);
select public.crear_equipo('Prueba me 2', 'prueba-me-2', 'titular', 'mid');
reset role;

-- ---------------------------------------------------------------------------
-- Directas
-- ---------------------------------------------------------------------------

select pg_temp.como(5);
select public.abrir_conversacion_directa('PRUEBA_ME6') as directa \gset
select is(public.abrir_conversacion_directa('prueba_me6'), :directa::bigint,
  'Abrirla otra vez da la misma conversación');
select throws_ok($$select public.abrir_conversacion_directa('prueba_me5')$$, 'P0001',
  'No puedes escribirte a ti mismo', 'No se escribe a sí mismo');
select lives_ok(format('select public.enviar_mensaje(%s, %L)', :directa, ' ¿Duo esta noche? '),
  'Envía un mensaje');
select is((select texto from public.mensajes where conversacion_id = :directa), '¿Duo esta noche?',
  'El mensaje queda sin espacios de más');
select throws_ok(format('select public.enviar_mensaje(%s, %L)', :directa, '   '), '23514', null,
  'Un mensaje vacío no se manda');
reset role;

select pg_temp.como(6);
select is(public.contar_conversaciones_sin_leer(), 1, 'El otro tiene una conversación sin leer');
select is((select count(*)::int from public.mensajes), 1, 'Y ve el mensaje');
select lives_ok(format('select public.marcar_conversacion_leida(%s)', :directa), 'La lee');
select is(public.contar_conversaciones_sin_leer(), 0, 'Ya no hay sin leer');
reset role;

select pg_temp.como(7);
select is_empty($$select 1 from public.mensajes$$, 'Un tercero no ve la conversación');
select throws_ok(format('select public.enviar_mensaje(%s, %L)', :directa, 'Hola'), 'P0001',
  'La conversación no existe', 'Ni escribe en ella');
reset role;
select pg_temp.como();
select throws_ok($$select 1 from public.mensajes$$, '42501', null, 'Anónimo no lee mensajes');
reset role;

-- Bloquear.
select pg_temp.como(6);
select lives_ok($$select public.bloquear_jugador('prueba_me5')$$, 'El 6 bloquea al 5');
reset role;
select pg_temp.como(5);
select throws_ok(format('select public.enviar_mensaje(%s, %L)', :directa, 'Hola?'), 'P0001',
  'No puedes escribirle a este jugador', 'El bloqueado ya no le escribe');
select throws_ok($$select public.abrir_conversacion_directa('prueba_me6')$$, 'P0001',
  'No puedes escribirle a este jugador', 'Ni abre otra conversación');
select is_empty($$select 1 from public.bloqueos$$, 'No ve quién lo bloqueó');
reset role;
select pg_temp.como(6);
select throws_ok(format('select public.enviar_mensaje(%s, %L)', :directa, 'Adiós'), 'P0001',
  'No puedes escribirle a este jugador', 'Quien bloqueó tampoco escribe');
select lives_ok($$select public.desbloquear_jugador('prueba_me5')$$, 'Lo desbloquea');
select lives_ok(format('select public.enviar_mensaje(%s, %L)', :directa, 'Va, a las 9'),
  'Y vuelven a escribirse');
reset role;

-- ---------------------------------------------------------------------------
-- Equipo y scrim
-- ---------------------------------------------------------------------------

select pg_temp.como(5);
select throws_ok(format('select public.abrir_conversacion_equipo(%s)', pg_temp.equipo(1)), '42501',
  null, 'Quien no es del equipo no usa su chat');
reset role;
select pg_temp.como(2);
select public.abrir_conversacion_equipo(pg_temp.equipo(1)) as equipo \gset
select lives_ok(format('select public.enviar_mensaje(%s, %L)', :equipo, 'Entreno a las 8'),
  'Un titular escribe en el chat del equipo');
reset role;
select pg_temp.como(11);
select is((select texto from public.mensajes where conversacion_id = :equipo), 'Entreno a las 8',
  'El propietario lo lee');
reset role;

insert into public.scrims (equipo_anfitrion_id, equipo_rival_id, inicio_en, formato, servidor,
  estado, creado_por)
values (pg_temp.equipo(1), pg_temp.equipo(2), now() + interval '1 day', 'BO3', 'LAN',
  'confirmada', pg_temp.u(11));
select id as scrim from public.scrims where equipo_anfitrion_id = pg_temp.equipo(1) \gset

select pg_temp.como(2);
select throws_ok(format('select public.abrir_conversacion_scrim(%s)', :scrim), '42501', null,
  'Un titular sin cargo no usa el chat de la scrim');
reset role;
select pg_temp.como(21);
select public.abrir_conversacion_scrim(:scrim) as chat_scrim \gset
select lives_ok(format('select public.enviar_mensaje(%s, %L)', :chat_scrim, 'Lobby: mnwc1'),
  'El rival escribe en el chat de la scrim');
reset role;
select pg_temp.como(11);
select is((select count(*)::int from public.mensajes where conversacion_id = :chat_scrim), 1,
  'El anfitrión lo lee');
reset role;

-- ---------------------------------------------------------------------------
-- Quién te escribe (decidido con Carlos, 12 dic 2026): todos, o solo quienes
-- tienen relación contigo (supuesto: mismo equipo, scrim, duo, o una invitación
-- que mandaste tú o que aceptaste).
-- ---------------------------------------------------------------------------

select is_empty($$select 1 from public.preferencias_mensajes where perfil_id = '00000000-0000-0000-0029-000000000002'$$,
  'Por defecto no hay preferencia: recibe de todos');
select pg_temp.como(5);
select public.abrir_conversacion_directa('prueba_me2') as con52 \gset
reset role;

select pg_temp.como(2);
select lives_ok($$insert into public.preferencias_mensajes (perfil_id, mensajes_directos)
  values ((select auth.uid()), 'relacionados')$$, 'El 2 elige solo quienes tienen relación');
select throws_ok($$update public.preferencias_mensajes set mensajes_directos = 'nadie'
  where perfil_id = (select auth.uid())$$, '23514', null, 'Solo esas dos opciones');
reset role;
select pg_temp.como(5);
select is_empty($$select 1 from public.preferencias_mensajes$$,
  'La preferencia de otro no se ve');
select throws_ok($$insert into public.preferencias_mensajes (perfil_id, mensajes_directos)
  values ('00000000-0000-0000-0029-000000000002', 'todos')$$, '42501', null,
  'Ni se cambia la de otro');
reset role;
select pg_temp.como();
select throws_ok($$select 1 from public.preferencias_mensajes$$, '42501', null,
  'Sin sesión no se lee');
reset role;

select pg_temp.como(5);
select throws_ok($$select public.abrir_conversacion_directa('prueba_me2')$$, 'P0001',
  'Este jugador solo recibe mensajes de quienes tienen relación con él',
  'Sin relación no se abre una conversación');
select throws_ok(format('select public.enviar_mensaje(%s, %L)', :con52, 'Hola'), 'P0001',
  'Este jugador solo recibe mensajes de quienes tienen relación con él',
  'Ni se escribe en una que ya existía');
reset role;

select pg_temp.como(11);
select lives_ok($$select public.abrir_conversacion_directa('prueba_me2')$$,
  'Un compañero de equipo sí le escribe');
reset role;

select pg_temp.como(21);
select throws_ok($$select public.abrir_conversacion_directa('prueba_me2')$$, 'P0001',
  'Este jugador solo recibe mensajes de quienes tienen relación con él',
  'El propietario de otro equipo, sin relación, no');
select public.invitar_jugador(pg_temp.equipo(2), pg_temp.u(2), 'suplente', 'adc');
select throws_ok($$select public.abrir_conversacion_directa('prueba_me2')$$, 'P0001',
  'Este jugador solo recibe mensajes de quienes tienen relación con él',
  'Invitarlo no basta: si no, cualquiera invita y cancela para escribirle');
reset role;
select pg_temp.como(2);
select public.responder_invitacion(
  (select id from public.invitaciones_equipos
   where perfil_id = pg_temp.u(2) and equipo_id = pg_temp.equipo(2)), true);
reset role;
select pg_temp.como(21);
select lives_ok($$select public.abrir_conversacion_directa('prueba_me2')$$,
  'Cuando él la acepta, sí');
reset role;

select pg_temp.como(2);
select lives_ok(format('select public.enviar_mensaje(%s, %L)', :con52, 'Ya puedes'),
  'Quien eligió la restricción sí escribe');
reset role;
select pg_temp.como(5);
select lives_ok(format('select public.enviar_mensaje(%s, %L)', :con52, 'Gracias'),
  'Y quien recibió su mensaje le puede contestar');
reset role;

-- Los propietarios 11 y 21 solo se relacionan por la scrim. Tomarla sin que el
-- anfitrión la confirme no cuenta: cualquiera la toma y la suelta.
select pg_temp.como(11);
insert into public.preferencias_mensajes (perfil_id, mensajes_directos)
values ((select auth.uid()), 'relacionados');
reset role;
update public.scrims set estado = 'tomada' where id = :scrim;
select pg_temp.como(21);
select throws_ok($$select public.abrir_conversacion_directa('prueba_me11')$$, 'P0001',
  'Este jugador solo recibe mensajes de quienes tienen relación con él',
  'Tomar una scrim sin que la confirmen no basta');
reset role;
update public.scrims set estado = 'confirmada' where id = :scrim;
select pg_temp.como(21);
select lives_ok($$select public.abrir_conversacion_directa('prueba_me11')$$,
  'Con la scrim confirmada, sí');
reset role;

-- ---------------------------------------------------------------------------
-- Cuenta anonimizada (decidido con Carlos, 12 dic 2026)
-- ---------------------------------------------------------------------------

select privado.anonimizar_perfil(pg_temp.u(6));
select pg_temp.como(5);
select throws_ok(format('select public.enviar_mensaje(%s, %L)', :directa, '¿Sigues ahí?'), 'P0001',
  'Esta cuenta ya no existe', 'No se le escribe a una cuenta anonimizada');
select is((select count(*)::int from public.mensajes where conversacion_id = :directa), 2,
  'La conversación anterior se sigue leyendo');
reset role;

-- ---------------------------------------------------------------------------
-- Límite e historial
-- ---------------------------------------------------------------------------

select pg_temp.como(7);
select public.abrir_conversacion_directa('prueba_me21') as spam \gset
select public.enviar_mensaje(:spam, 'Mensaje ' || n) from generate_series(1, 20) n;
select throws_ok(format('select public.enviar_mensaje(%s, %L)', :spam, 'Uno más'), 'P0001',
  'Vas muy rápido; espera un momento', 'Más de 20 por minuto no se mandan');
reset role;

select throws_ok(format('delete from public.mensajes where conversacion_id = %s', :directa),
  'P0001', null, 'Los mensajes no se borran');

select * from finish();
rollback;
