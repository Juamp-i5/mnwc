begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. El 2 es admin; el 5 y el 6 son jugadores; el 11 tiene equipo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0028-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.avisos(n int, p_tipo text) returns int language sql stable as
$$ select count(*)::int from public.notificaciones where perfil_id = pg_temp.u(n) and tipo = p_tipo $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'so' || n || '@prueba.test' from unnest(array[2, 5, 6, 11]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_so' || n from unnest(array[2, 5, 6, 11]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
select pg_temp.como(11);
select public.crear_equipo('Prueba so 1', 'prueba-so-1', 'titular', 'mid');
reset role;

-- ---------------------------------------------------------------------------
-- Abrir
-- ---------------------------------------------------------------------------

select pg_temp.como(5);
select lives_ok($$select public.abrir_ticket('sugerencia', 'Más formatos de scrim',
  'Estaría bien poder elegir BO2.')$$, 'Un jugador abre un ticket');
select lives_ok($$select public.abrir_ticket('reporte', 'Insultos en partida',
  'Nos insultó todo el partido.', 'PRUEBA_SO6', 'prueba so 1')$$,
  'Un reporte señala a un jugador y a un equipo, sin importar mayúsculas');
select throws_ok($$select public.abrir_ticket('reporte', 'Alguien', 'Texto', 'nadie_existe')$$,
  'P0001', 'No existe un jugador con ese nombre de usuario', 'El jugador reportado debe existir');
select throws_ok($$select public.abrir_ticket('sugerencia', 'Idea', 'Texto', 'prueba_so6')$$,
  '23514', null, 'Solo un reporte señala a alguien');
select throws_ok($$select public.abrir_ticket('queja', 'Algo', 'Texto')$$, '23514', null,
  'El tipo es de la lista');
select throws_ok($$select public.abrir_ticket('sugerencia', 'Hola', '   ')$$, '23514', null,
  'El mensaje no va vacío');
reset role;

select is(pg_temp.avisos(2, 'ticket_nuevo'), 2, 'A los admins les llega cada ticket nuevo');
select is((select jugador_reportado_id from public.tickets_soporte
  where tipo = 'reporte' and perfil_id = pg_temp.u(5)),
  pg_temp.u(6), 'Queda quién fue reportado');

select id as ticket from public.tickets_soporte
where tipo = 'sugerencia' and perfil_id = pg_temp.u(5) \gset

-- ---------------------------------------------------------------------------
-- Quién lo ve
-- ---------------------------------------------------------------------------

select pg_temp.como(5);
select is((select count(*)::int from public.tickets_soporte), 2, 'Quien lo abrió ve sus tickets');
select is((select count(*)::int from public.mensajes_ticket), 2, 'Y sus mensajes');
reset role;
select pg_temp.como(6);
select is_empty($$select 1 from public.tickets_soporte$$, 'Otro jugador no los ve');
select is_empty($$select 1 from public.mensajes_ticket$$, 'Ni sus mensajes, aunque lo reporten');
select throws_ok(format('select public.responder_ticket(%s, %L)', :ticket, 'Me meto'), 'P0001',
  'El ticket no existe', 'Ni responde en él');
reset role;
select pg_temp.como(2);
select is((select count(*)::int from public.tickets_soporte where perfil_id = pg_temp.u(5)), 2,
  'El admin ve los tickets de los demás');
reset role;
select pg_temp.como();
select throws_ok($$select 1 from public.tickets_soporte$$, '42501', null, 'Anónimo no los lee');
reset role;

-- ---------------------------------------------------------------------------
-- Conversación y cierre
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select lives_ok(format('select public.responder_ticket(%s, %L)', :ticket,
  'Gracias, lo vamos a revisar.'), 'El admin responde');
reset role;
select is((select estado from public.tickets_soporte where id = :ticket), 'respondido',
  'Respondido por un admin, espera al jugador');
select is(pg_temp.avisos(5, 'ticket_respondido'), 1, 'Al jugador le llega el aviso');
select is((select de_admin from public.mensajes_ticket where ticket_id = :ticket order by id desc limit 1),
  true, 'El mensaje queda marcado como de un admin');

select pg_temp.como(5);
select lives_ok(format('select public.responder_ticket(%s, %L)', :ticket, '¡Gracias!'),
  'El jugador contesta');
select throws_ok(format('select public.cerrar_ticket(%s)', :ticket), '42501', null,
  'El jugador no lo cierra');
reset role;
select is((select estado from public.tickets_soporte where id = :ticket), 'abierto',
  'Contestado por el jugador, vuelve a esperar a un admin');

select pg_temp.como(2);
select lives_ok(format('select public.cerrar_ticket(%s)', :ticket), 'El admin lo cierra');
reset role;
select is(pg_temp.avisos(5, 'ticket_cerrado'), 1, 'Al jugador le avisan que se cerró');
select pg_temp.como(5);
select throws_ok(format('select public.responder_ticket(%s, %L)', :ticket, 'Otra cosa'), 'P0001',
  'El ticket está cerrado', 'Cerrado ya no recibe mensajes');
reset role;

-- Los mensajes son historial.
select throws_ok(format('delete from public.mensajes_ticket where ticket_id = %s', :ticket),
  'P0001', null, 'Los mensajes no se borran');

select * from finish();
rollback;
