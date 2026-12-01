begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos a, b y c: sus capitanes son 11, 21 y 31; 12 juega
-- en a sin ser capitán. El 1 es un usuario normal y el 2, admin. Solo 21
-- entró con Discord.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0005-' || lpad(n::text, 12, '0'))::uuid $$;

-- Cambia al rol de un usuario; sin número, a anónimo.
create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(p_letra text) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-scrim-' || p_letra $$;

create function pg_temp.publicar(p_letra text, p_en interval default interval '2 days')
returns bigint language sql as $$
  select public.publicar_scrim(pg_temp.equipo(p_letra), now() + p_en, 'BO3', null, null) $$;

-- Definer: el estado y el rival, aunque el rol no vea la scrim.
create function pg_temp.estado(p_id bigint) returns text
language sql stable security definer as $$
  select s.estado || ' ' || coalesce(e.slug, '-')
  from public.scrims s left join public.equipos e on e.id = s.equipo_rival_id
  where s.id = p_id $$;

-- Los avisos de scrims de un usuario: tipo y, si está leído, una marca.
create function pg_temp.avisos(n int) returns text
language sql stable security definer as $$
  select coalesce(string_agg(tipo || case when leida_en is null then '' else '*' end,
    ' ' order by id), '')
  from public.notificaciones where perfil_id = pg_temp.u(n) and scrim_id is not null $$;

-- Los ids de las scrims de la prueba, para cualquier rol.
create temp table ids (n int primary key, id bigint);
grant all on ids to anon, authenticated;
create function pg_temp.s(p_n int) returns bigint language sql stable as
$$ select id from ids where n = p_n $$;

create function pg_temp.visible(p_id bigint) returns boolean language sql stable as
$$ select exists (select 1 from public.scrims where id = p_id) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'scrim' || n || '@prueba.test' from unnest(array[1, 2, 11, 12, 21, 31]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_scrim' || n from unnest(array[1, 2, 11, 12, 21, 31]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into auth.identities (provider_id, user_id, identity_data, provider)
values ('900000000000000021', pg_temp.u(21),
  jsonb_build_object('sub', '900000000000000021', 'full_name', 'capitan_b',
    'name', 'capitan_b#0'), 'discord');

insert into public.equipos (nombre, slug, creado_por)
select 'Prueba scrim ' || l, 'prueba-scrim-' || l, pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c']) with ordinality x (l, i);
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(l), pg_temp.u(i::int * 10 + 1), 'titular', 'mid', true, 'propietario',
  pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c']) with ordinality x (l, i);
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, creado_por)
values (pg_temp.equipo('a'), pg_temp.u(12), 'titular', 'top', pg_temp.u(11));

-- ---------------------------------------------------------------------------
-- Estructura
-- ---------------------------------------------------------------------------

select is_empty($$
  select r.r, p.p
  from (values ('anon'), ('authenticated'), ('service_role')) r (r)
  cross join (values ('insert'), ('update'), ('delete'), ('truncate')) p (p)
  where has_table_privilege(r.r, 'public.scrims', p.p)
$$, 'Nadie escribe directo en scrims');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado'
    and p.proname in ('capitan_de', 'avisar_scrim', 'cerrar_scrims_pasadas')
    and (has_function_privilege('authenticated', p.oid, 'execute')
      or has_function_privilege('anon', p.oid, 'execute'))
$$, 'Un usuario no ejecuta las funciones internas de scrims');

select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado'
    and p.proname in ('capitan_de', 'avisar_scrim', 'cerrar_scrims_pasadas')),
  3::bigint, 'Las funciones internas existen');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privado')
    and p.proname in ('publicar_scrim', 'aceptar_scrim', 'responder_scrim',
      'cancelar_scrim', 'contacto_scrim')
    and (has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('service_role', p.oid, 'execute'))
$$, 'Ni anónimo ni el servidor manejan scrims');

-- ---------------------------------------------------------------------------
-- Publicar: solo el capitán, en el futuro
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
insert into ids select 1, pg_temp.publicar('a');
select is(pg_temp.estado(pg_temp.s(1)), 'disponible -', 'El capitán publica una scrim');
select results_eq($$
  select servidor, formato, creado_por from public.scrims where id = pg_temp.s(1)
$$, $$values ('LAN'::text, 'BO3'::text, pg_temp.u(11))$$, 'En LAN, con su formato y su autor');
select throws_ok($$select pg_temp.publicar('a', interval '-1 minute')$$, 'P0001',
  'La scrim debe empezar en el futuro', 'No se publica en el pasado');
select throws_ok($$select public.publicar_scrim(pg_temp.equipo('a'), now() + interval '1 day',
  'BO2', null, null)$$, '23514', null, 'El formato es BO1, BO3 o BO5');
select throws_ok($$select public.publicar_scrim(pg_temp.equipo('a'), now() + interval '1 day',
  'BO1', 14::smallint, 13::smallint)$$, '23514', null, 'El rango mínimo no pasa del máximo');
select throws_ok($$select pg_temp.publicar('b')$$, '42501', null,
  'No se publica por un equipo ajeno');
reset role;

select pg_temp.como(12);
select throws_ok($$select pg_temp.publicar('a')$$, '42501', null,
  'Un jugador que no es capitán no publica');
reset role;
select pg_temp.como();
select throws_ok($$select pg_temp.publicar('a')$$, '42501', null, 'Anónimo no publica');
select is(pg_temp.visible(pg_temp.s(1)), true, 'Anónimo ve las disponibles');
reset role;

-- ---------------------------------------------------------------------------
-- Aceptar: un solo equipo, nunca el anfitrión
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select throws_ok(format('select public.aceptar_scrim(%s, %s)', pg_temp.s(1),
  pg_temp.equipo('a')), 'P0001', 'No puedes aceptar una scrim de tu propio equipo',
  'El anfitrión no acepta la suya');
reset role;
select pg_temp.como(12);
select throws_ok(format('select public.aceptar_scrim(%s, %s)', pg_temp.s(1),
  pg_temp.equipo('a')), '42501', null, 'Un jugador que no es capitán no acepta');
reset role;

select pg_temp.como(21);
select lives_ok(format('select public.aceptar_scrim(%s, %s)', pg_temp.s(1),
  pg_temp.equipo('b')), 'Otro capitán la acepta');
select is(pg_temp.estado(pg_temp.s(1)), 'tomada prueba-scrim-b', 'Queda tomada por b');
reset role;
select is(pg_temp.avisos(11), 'scrim_tomada', 'Se avisa al capitán anfitrión');

select pg_temp.como(31);
select throws_ok(format('select public.aceptar_scrim(%s, %s)', pg_temp.s(1),
  pg_temp.equipo('c')), 'P0001', 'La scrim ya no está disponible',
  'Un segundo equipo ya no la toma');
select is(pg_temp.visible(pg_temp.s(1)), false, 'Tomada, otros no la ven');
reset role;
select pg_temp.como();
select is(pg_temp.visible(pg_temp.s(1)), false, 'Anónimo tampoco');
reset role;
select pg_temp.como(2);
select is(pg_temp.visible(pg_temp.s(1)), true, 'El admin sí');
reset role;
select pg_temp.como(21);
select is(pg_temp.visible(pg_temp.s(1)), true, 'El rival la ve');
reset role;

-- ---------------------------------------------------------------------------
-- Responder: solo el anfitrión
-- ---------------------------------------------------------------------------

select pg_temp.como(21);
select throws_ok(format('select public.responder_scrim(%s, true)', pg_temp.s(1)),
  '42501', null, 'El rival no se confirma solo');
select is_empty(format('select * from public.contacto_scrim(%s)', pg_temp.s(1)),
  'Sin confirmar no hay contacto');
reset role;

select pg_temp.como(11);
select lives_ok(format('select public.responder_scrim(%s, false)', pg_temp.s(1)),
  'El anfitrión rechaza');
select is(pg_temp.estado(pg_temp.s(1)), 'disponible -', 'Vuelve a estar disponible');
reset role;
select is(pg_temp.avisos(11), 'scrim_tomada*', 'Su aviso queda leído');
select is(pg_temp.avisos(21), 'scrim_rechazada', 'Se avisa al rival rechazado');

select pg_temp.como(21);
select lives_ok(format('select public.aceptar_scrim(%s, %s)', pg_temp.s(1),
  pg_temp.equipo('b')), 'La vuelve a aceptar');
reset role;
select pg_temp.como(11);
select lives_ok(format('select public.responder_scrim(%s, true)', pg_temp.s(1)),
  'El anfitrión confirma');
select is(pg_temp.estado(pg_temp.s(1)), 'confirmada prueba-scrim-b', 'Queda confirmada');
select throws_ok(format('select public.responder_scrim(%s, true)', pg_temp.s(1)),
  'P0001', 'La scrim ya no espera respuesta', 'No se responde dos veces');
reset role;
select is(pg_temp.avisos(21), 'scrim_rechazada scrim_confirmada', 'Se avisa al rival');

-- ---------------------------------------------------------------------------
-- Contacto: el Discord del otro capitán, solo confirmada
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select results_eq(format('select nombre_usuario, discord_usuario, discord_id
  from public.contacto_scrim(%s)', pg_temp.s(1)),
  $$values ('prueba_scrim21'::text, 'capitan_b'::text, '900000000000000021'::text)$$,
  'El anfitrión ve el Discord del rival');
reset role;
select pg_temp.como(21);
select results_eq(format('select nombre_usuario, discord_usuario
  from public.contacto_scrim(%s)', pg_temp.s(1)),
  $$values ('prueba_scrim11'::text, null::text)$$,
  'El rival ve al anfitrión; sin Discord, sin usuario');
reset role;
select pg_temp.como(12);
select is_empty(format('select * from public.contacto_scrim(%s)', pg_temp.s(1)),
  'Un jugador que no es capitán no ve el contacto');
reset role;
select pg_temp.como(31);
select is_empty(format('select * from public.contacto_scrim(%s)', pg_temp.s(1)),
  'Un capitán ajeno tampoco');
reset role;

-- ---------------------------------------------------------------------------
-- Cancelar: cualquiera de los dos capitanes o un admin con motivo
-- ---------------------------------------------------------------------------

select pg_temp.como(31);
select throws_ok(format('select public.cancelar_scrim(%s, null)', pg_temp.s(1)),
  '42501', null, 'Un capitán ajeno no cancela');
reset role;
select pg_temp.como(21);
select lives_ok(format('select public.cancelar_scrim(%s, null)', pg_temp.s(1)),
  'El rival cancela una confirmada');
select is(pg_temp.estado(pg_temp.s(1)), 'cancelada prueba-scrim-b', 'Queda cancelada');
select throws_ok(format('select public.cancelar_scrim(%s, null)', pg_temp.s(1)),
  'P0001', 'La scrim ya no se puede cancelar', 'No se cancela dos veces');
reset role;
select is(pg_temp.avisos(11), 'scrim_tomada* scrim_tomada* scrim_cancelada',
  'Se avisa al anfitrión');
select is(pg_temp.avisos(21), 'scrim_rechazada scrim_confirmada',
  'Quien cancela no recibe aviso');

select pg_temp.como(11);
insert into ids select 2, pg_temp.publicar('a');
reset role;
select pg_temp.como(21);
select public.aceptar_scrim(pg_temp.s(2), pg_temp.equipo('b'));
reset role;
select pg_temp.como(1);
select throws_ok(format('select public.cancelar_scrim(%s, %L)', pg_temp.s(2), 'x'),
  '42501', null, 'Un usuario normal no cancela');
reset role;
select pg_temp.como(2);
select throws_ok(format('select public.cancelar_scrim(%s, null)', pg_temp.s(2)),
  'P0001', 'El motivo es obligatorio', 'El admin cancela con motivo');
select lives_ok(format('select public.cancelar_scrim(%s, %L)', pg_temp.s(2), 'Spam'),
  'El admin cancela');
reset role;
select is(pg_temp.estado(pg_temp.s(2)), 'cancelada prueba-scrim-b', 'Queda cancelada');
select is(pg_temp.avisos(11) like '%scrim_tomada* scrim_cancelada', true,
  'Se avisa al anfitrión y su aviso pendiente queda leído');
select is(pg_temp.avisos(21) like '%scrim_cancelada', true, 'Y al rival');
select results_eq(format($$select actor_id, motivo from privado.auditoria
  where tabla = 'scrims' and registro_id = '%s'$$, pg_temp.s(2)),
  $$values (pg_temp.u(2), 'Spam'::text)$$, 'La cancelación del admin queda auditada');

-- ---------------------------------------------------------------------------
-- Disolver un equipo cancela sus scrims pendientes
-- ---------------------------------------------------------------------------

select pg_temp.como(31);
insert into ids select 3, pg_temp.publicar('c');
reset role;
select pg_temp.como(11);
insert into ids select 4, pg_temp.publicar('a');
reset role;
select pg_temp.como(31);
select public.aceptar_scrim(pg_temp.s(4), pg_temp.equipo('c'));
select lives_ok(format('select public.disolver_equipo(%s)', pg_temp.equipo('c')),
  'El capitán disuelve su equipo');
reset role;
select is(pg_temp.estado(pg_temp.s(3)), 'cancelada -', 'Su scrim publicada se cancela');
select is(pg_temp.estado(pg_temp.s(4)), 'cancelada prueba-scrim-c',
  'La que había tomado también');
select is(pg_temp.avisos(11) like '%scrim_tomada* scrim_cancelada', true,
  'Se avisa al otro capitán');

-- ---------------------------------------------------------------------------
-- Con el tiempo: las pendientes se cancelan al empezar; las confirmadas se
-- juegan 3 horas después.
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
insert into ids select 5, pg_temp.publicar('a');
insert into ids select 6, pg_temp.publicar('a');
insert into ids select 7, pg_temp.publicar('a');
insert into ids select 8, pg_temp.publicar('a');
reset role;
select pg_temp.como(21);
select public.aceptar_scrim(pg_temp.s(6), pg_temp.equipo('b'));
select public.aceptar_scrim(pg_temp.s(7), pg_temp.equipo('b'));
select public.aceptar_scrim(pg_temp.s(8), pg_temp.equipo('b'));
reset role;
select pg_temp.como(11);
select public.responder_scrim(pg_temp.s(7), true);
select public.responder_scrim(pg_temp.s(8), true);
reset role;

update public.scrims set inicio_en = now() - interval '1 minute'
where id in (pg_temp.s(5), pg_temp.s(6));
update public.scrims set inicio_en = now() - interval '3 hours' where id = pg_temp.s(7);
update public.scrims set inicio_en = now() - interval '1 hour' where id = pg_temp.s(8);

select pg_temp.como(21);
select throws_ok(format('select public.cancelar_scrim(%s, null)', pg_temp.s(5)),
  '42501', null, 'Disponible, el capitán de otro equipo no la cancela');
reset role;
select pg_temp.como(11);
select throws_ok(format('select public.responder_scrim(%s, true)', pg_temp.s(6)),
  'P0001', 'La scrim ya no espera respuesta', 'Empezada, ya no se confirma');
reset role;

select lives_ok('select privado.cerrar_scrims_pasadas()', 'La tarea corre');
select is(pg_temp.estado(pg_temp.s(5)), 'cancelada -', 'Disponible y empezada: cancelada');
select is(pg_temp.estado(pg_temp.s(6)), 'cancelada prueba-scrim-b',
  'Tomada sin confirmar: cancelada');
select is(pg_temp.estado(pg_temp.s(7)), 'jugada prueba-scrim-b',
  'Confirmada hace 3 horas: jugada');
select is(pg_temp.estado(pg_temp.s(8)), 'confirmada prueba-scrim-b',
  'Confirmada hace 1 hora: sigue confirmada');
select is((select count(*) from public.notificaciones
  where scrim_id in (pg_temp.s(5), pg_temp.s(6), pg_temp.s(7))
    and tipo = 'scrim_cancelada'), 0::bigint, 'La tarea no avisa');
select is((select count(*) from public.notificaciones
  where scrim_id = pg_temp.s(6) and leida_en is null), 0::bigint,
  'Pero el aviso pendiente queda leído');

select pg_temp.como(11);
select lives_ok(format('select public.cancelar_scrim(%s, null)', pg_temp.s(8)),
  'Empezada, una confirmada se puede cancelar (no se presentaron)');
select throws_ok(format('select public.cancelar_scrim(%s, null)', pg_temp.s(7)),
  'P0001', 'La scrim ya no se puede cancelar', 'Jugada, ya no');
reset role;

select * from finish();
rollback;
