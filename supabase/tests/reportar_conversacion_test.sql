begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- «Reportar conversación» (decidido con Carlos, 12 dic 2026): abre un ticket de
-- Soporte con la conversación adjunta; solo así un admin la lee. El 1 reporta
-- al 2; el 3 es admin; el 4 no tiene que ver.

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0069-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'rc' || n || '@prueba.test' from generate_series(1, 4) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_rc' || n from generate_series(1, 4) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(3), 'admin');

select pg_temp.como(1);
select public.abrir_conversacion_directa('prueba_rc2') as conversacion \gset
select throws_ok(format('select public.reportar_conversacion(%s, %L)', :conversacion, 'Me insulta'),
  'P0001', 'La conversación no tiene mensajes', 'Sin mensajes no hay qué reportar');
select public.enviar_mensaje(:conversacion, 'Hola, ¿scrim?');
reset role;
select pg_temp.como(2);
select public.enviar_mensaje(:conversacion, 'Eres malísimo');
reset role;

select pg_temp.como(4);
select throws_ok(format('select public.reportar_conversacion(%s, %L)', :conversacion, 'Spam'),
  'P0001', 'La conversación no existe', 'Quien no está en ella no la reporta');
reset role;

select pg_temp.como(1);
select public.reportar_conversacion(:conversacion, ' Me insulta ') as ticket \gset
select is((select concat_ws(' ', tipo, asunto) from public.tickets_soporte where id = :ticket),
  'reporte Reporte de conversación', 'Abre un ticket de reporte');
select is((select jugador_reportado_id from public.tickets_soporte where id = :ticket),
  pg_temp.u(2), 'En una directa, reporta al otro jugador');
select is((select texto from public.mensajes_ticket where ticket_id = :ticket), 'Me insulta',
  'Con el motivo como primer mensaje');
-- Lo que se escribe después no va en el reporte.
select public.enviar_mensaje(:conversacion, 'Ya, lo reporté');
select throws_ok(format('select public.reportar_conversacion(%s, %L)', :conversacion, 'Otra vez'),
  'P0001', 'Ya reportaste esta conversación; un admin la está revisando',
  'Mientras el reporte siga abierto, no se repite');
reset role;

select is((select count(*)::int from public.notificaciones
  where perfil_id = pg_temp.u(3) and tipo = 'ticket_nuevo' and ticket_id = :ticket), 1,
  'Al admin le llega el aviso');

select pg_temp.como(3);
select is_empty($$select 1 from public.mensajes$$, 'El admin sigue sin leer los mensajes directo');
select results_eq(format('select autor, texto from public.conversacion_reportada(%s)', :ticket),
  $$values ('prueba_rc1', 'Hola, ¿scrim?'), ('prueba_rc2', 'Eres malísimo')$$,
  'Pero ve la conversación adjunta, hasta el reporte');
reset role;

select pg_temp.como(1);
select throws_ok(format('select * from public.conversacion_reportada(%s)', :ticket), '42501', null,
  'Solo un admin la consulta así');
reset role;
-- Límite: 10 reportes por hora.
insert into public.tickets_soporte (perfil_id, tipo, asunto, reporta_hasta_mensaje_id)
select pg_temp.u(2), 'reporte', 'Reporte de conversación',
  (select max(id) from public.mensajes where conversacion_id = :conversacion)
from generate_series(1, 10);
select pg_temp.como(2);
select throws_ok(format('select public.reportar_conversacion(%s, %L)', :conversacion, 'Spam'),
  'P0001', 'Ya hiciste muchos reportes; espera un momento', 'Más de 10 por hora no');
reset role;

select ok(not has_function_privilege('anon', 'public.reportar_conversacion(bigint, text)',
  'execute'), 'Sin sesión no se reporta');

-- El 4 le escribe al 1, que luego borra su cuenta. La conversación es larga.
select pg_temp.como(4);
select public.abrir_conversacion_directa('prueba_rc1') as larga \gset
select public.enviar_mensaje(:larga, 'Hola');
reset role;
insert into public.mensajes (conversacion_id, autor_id, texto)
select :larga, pg_temp.u(4), 'm' || n from generate_series(1, 205) n;
select privado.anonimizar_perfil(pg_temp.u(1));

select pg_temp.como(4);
select public.reportar_conversacion(:larga, 'Me molestó') as ticket_larga \gset
select is((select jugador_reportado_id from public.tickets_soporte where id = :ticket_larga),
  null::uuid, 'Una cuenta anonimizada no queda como reportada');
reset role;

select pg_temp.como(3);
select is((select count(*)::int from public.conversacion_reportada(:ticket_larga)), 200,
  'El admin ve como mucho los últimos 200 mensajes');
select is((select r.texto from public.conversacion_reportada(:ticket_larga)
    with ordinality r (autor, texto, creado_en, n) where r.n = 1), 'm6',
  'Los últimos, en orden');
reset role;

select * from finish();
rollback;
