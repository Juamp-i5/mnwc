begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Usuarios 1..9; el 1 es capitán y el 9 admin.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0002-' || lpad(n::text, 12, '0'))::uuid $$;

-- Cambia al rol de un usuario; sin número, a anónimo.
create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo() returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-avisos' $$;

create function pg_temp.invitar(n int) returns bigint language sql as
$$ select public.invitar_jugador(pg_temp.equipo(), pg_temp.u(n), 'staff', null) $$;

create function pg_temp.invitacion(n int) returns bigint language sql as $$
  select id from public.invitaciones_equipos
  where perfil_id = pg_temp.u(n) order by id desc limit 1 $$;

-- Deja al usuario n con la cuenta <puuid> pedida y c comprobaciones gastadas.
create function pg_temp.verificar(n int, p_puuid text, c int default 0)
returns void language plpgsql as $$
begin
  if not exists (select 1 from privado.verificaciones_riot where perfil_id = pg_temp.u(n)) then
    perform privado.registrar_intento_riot(pg_temp.u(n));
  end if;
  perform privado.iniciar_verificacion_riot(
    pg_temp.u(n), p_puuid, 'Nombre', 'LAN', 'LAN', 5000);
  update privado.verificaciones_riot set comprobaciones = c where perfil_id = pg_temp.u(n);
end $$;

create function pg_temp.vincular(n int, p_puuid text, p_metodo text default 'icono')
returns bigint language sql as $$
  select public.vincular_cuenta_riot(
    pg_temp.u(n), p_puuid, 'Nombre', 'LAN', 'LAN', p_metodo) $$;

create function pg_temp.fallar(n int, p_puuid text) returns void language sql as
$$ select public.fallar_verificacion_riot(pg_temp.u(n), p_puuid) $$;

-- Avisos del usuario n en orden: tipo, Riot ID y si está leído.
create function pg_temp.avisos(n int) returns setof text language sql as $$
  select concat_ws(' ', tipo, riot_id, case when leida_en is not null then 'leida' end)
  from public.notificaciones where perfil_id = pg_temp.u(n) order by id $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'aviso' || n || '@prueba.test' from generate_series(1, 9) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_aviso' || n from generate_series(1, 9) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(9), 'admin');

select pg_temp.como(1);
select public.crear_equipo('Prueba avisos', 'prueba-avisos', 'titular', 'mid');
reset role;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

select is_empty($$
  select r.r, p.p
  from (values ('anon'), ('authenticated'), ('service_role')) r (r)
  cross join (values ('insert'), ('update'), ('delete'), ('truncate')) p (p)
  where has_table_privilege(r.r, 'public.notificaciones', p.p)
    or (p.p in ('insert', 'update')
      and has_any_column_privilege(r.r, 'public.notificaciones', p.p))
$$, 'Nadie escribe directo: las crea la base');

select is_empty($$
  select r.r, p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  cross join (values ('anon'), ('authenticated')) r (r)
  where n.nspname in ('public', 'privado')
    and p.proname in ('fallar_verificacion_riot', 'cerrar_verificaciones_riot_vencidas',
      'borrar_notificaciones_viejas', 'avisar_invitacion', 'avisar_fallo_riot')
    and has_function_privilege(r.r, p.oid, 'execute')
$$, 'Un usuario no crea, cierra ni borra avisos');

select is_empty($$
  select p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privado')
    and p.proname in ('cerrar_verificaciones_riot_vencidas', 'borrar_notificaciones_viejas',
      'avisar_invitacion', 'avisar_fallo_riot')
    and has_function_privilege('service_role', p.oid, 'execute')
$$, 'El servidor tampoco: solo informa el resultado de una comprobación');

select pg_temp.como();
select throws_ok('select id from public.notificaciones', '42501', null,
  'Anónimo no lee avisos');
select throws_ok('select public.marcar_notificacion_leida(1)', '42501', null,
  'Anónimo no marca avisos');
reset role;

-- ---------------------------------------------------------------------------
-- Invitaciones
-- ---------------------------------------------------------------------------

select pg_temp.como(1);
select lives_ok('select pg_temp.invitar(2)', 'Invita a 2');
select is_empty('select id from public.notificaciones',
  'El capitán no ve el aviso que recibió el jugador');
select throws_ok('select pg_temp.invitar(2)', '23505', null, 'Repetir la invitación falla');
reset role;

select results_eq('select pg_temp.avisos(2)', $$values ('invitacion_equipo')$$,
  'Invitar crea un solo aviso; la repetida no deja otro');

select pg_temp.como(2);
select results_eq(
  $$select i.estado, e.nombre from public.notificaciones n
    join public.invitaciones_equipos i on i.id = n.invitacion_id
    join public.equipos e on e.id = i.equipo_id$$,
  $$values ('pendiente', 'Prueba avisos')$$,
  'El equipo y el estado se leen de la invitación');
reset role;

select pg_temp.como(3);
select is_empty('select id from public.notificaciones', 'Otro usuario no lo ve');
reset role;
select pg_temp.como(9);
select is_empty('select id from public.notificaciones', 'Un admin tampoco');
reset role;

select pg_temp.como(2);
select lives_ok('select public.responder_invitacion(pg_temp.invitacion(2), false)',
  'Rechaza');
reset role;
select results_eq('select pg_temp.avisos(2)', $$values ('invitacion_equipo leida')$$,
  'Responder marca el aviso como leído');

select pg_temp.como(1);
select lives_ok('select pg_temp.invitar(2)', 'Lo invita otra vez');
reset role;
select results_eq('select pg_temp.avisos(2)',
  $$values ('invitacion_equipo leida'), ('invitacion_equipo')$$,
  'Cada invitación tiene su aviso');

select pg_temp.como(1);
select lives_ok('select public.cancelar_invitacion(pg_temp.invitacion(2))', 'Cancela');
reset role;
select results_eq('select pg_temp.avisos(2)',
  $$values ('invitacion_equipo leida'), ('invitacion_equipo leida')$$,
  'Cancelar lo marca como leído');

-- ---------------------------------------------------------------------------
-- Marcar como leídas
-- ---------------------------------------------------------------------------

select pg_temp.como(1);
select lives_ok(format('select pg_temp.invitar(%s)', n), 'Invita a ' || n)
from generate_series(3, 4) n;
reset role;
create temp table aviso as
  select id, perfil_id from public.notificaciones where leida_en is null;
grant select on aviso to authenticated;

select pg_temp.como(4);
select lives_ok($$select public.marcar_notificacion_leida(id) from aviso
  where perfil_id = pg_temp.u(3)$$, 'Marcar el de otro no da error');
select lives_ok('select public.marcar_notificaciones_leidas((select max(id) from aviso))',
  'Marca todas hasta la última');
select throws_ok('update public.notificaciones set leida_en = null', '42501', null,
  'No se desmarca directo');
reset role;
select results_eq('select pg_temp.avisos(3)', $$values ('invitacion_equipo')$$,
  'El aviso de 3 sigue sin leer');
select results_eq('select pg_temp.avisos(4)', $$values ('invitacion_equipo leida')$$,
  'El suyo quedó leído');

select pg_temp.como(3);
select lives_ok('select public.marcar_notificaciones_leidas(
  (select id - 1 from aviso where perfil_id = pg_temp.u(3)))', 'Marca solo las anteriores');
reset role;
select results_eq('select pg_temp.avisos(3)', $$values ('invitacion_equipo')$$,
  'Una que llegó después de cargar la lista sigue sin leer');

update public.notificaciones set leida_en = now() - interval '1 hour'
where perfil_id = pg_temp.u(4);
select pg_temp.como(4);
select lives_ok($$select public.marcar_notificacion_leida(id) from aviso
  where perfil_id = pg_temp.u(4)$$, 'Marca una leída');
reset role;
select is((select leida_en from public.notificaciones where perfil_id = pg_temp.u(4)),
  now() - interval '1 hour', 'Conserva cuándo se leyó');

select pg_temp.como(3);
select lives_ok($$select public.marcar_notificacion_leida(id) from aviso
  where perfil_id = pg_temp.u(3)$$, 'Marca la suya');
reset role;
select results_eq('select pg_temp.avisos(3)', $$values ('invitacion_equipo leida')$$,
  'Quedó leída');

-- ---------------------------------------------------------------------------
-- Riot: no se pudo
-- ---------------------------------------------------------------------------

select pg_temp.verificar(5, 'n-5', 1);
set local role service_role;
select lives_ok($$select pg_temp.fallar(5, 'n-5')$$, 'Informa que la primera no coincidió');
reset role;
select is_empty('select pg_temp.avisos(5)', 'Falta el reintento: todavía no se avisa');

update privado.verificaciones_riot set comprobaciones = 2 where perfil_id = pg_temp.u(5);
set local role service_role;
select is((select fallida from public.leer_verificacion_riot(pg_temp.u(5))), false,
  'Mientras Riot no responde al reintento no ha fallado');
select lives_ok($$select pg_temp.fallar(5, 'n-otra')$$, 'Informa de una cuenta anterior');
reset role;
select is_empty('select pg_temp.avisos(5)', 'La respuesta de otra cuenta no la cierra');

set local role service_role;
select lives_ok($$select pg_temp.fallar(5, 'n-5')$$, 'Informa que el reintento no coincidió');
select is((select fallida from public.leer_verificacion_riot(pg_temp.u(5))), true, 'Falló');
select lives_ok($$select pg_temp.fallar(5, 'n-5')$$, 'Informarlo otra vez no da error');
select throws_ok($$select pg_temp.vincular(5, 'n-5')$$, 'P0001',
  'La verificación ya no está pendiente', 'Después del aviso de fallo no se vincula');
reset role;
select results_eq('select pg_temp.avisos(5)', $$values ('riot_fallida Nombre#LAN')$$,
  'Se avisa una sola vez');

-- Vencidas
select pg_temp.verificar(6, 'n-6');
select pg_temp.verificar(7, 'n-7');
update privado.verificaciones_riot set vence_en = now() where perfil_id = pg_temp.u(6);
select lives_ok('select privado.cerrar_verificaciones_riot_vencidas()', 'Cierra las vencidas');
select lives_ok('select privado.cerrar_verificaciones_riot_vencidas()', 'Se repite cada minuto');
select results_eq('select pg_temp.avisos(6)', $$values ('riot_fallida Nombre#LAN')$$,
  'Vencer avisa una sola vez');
select is_empty('select pg_temp.avisos(7)', 'La vigente no se cierra');

select pg_temp.verificar(6, 'n-6');
select is((select fallida from privado.leer_verificacion_riot(pg_temp.u(6))), false,
  'Pedir otra empieza de nuevo');
update privado.verificaciones_riot set vence_en = now() where perfil_id = pg_temp.u(6);
select privado.cerrar_verificaciones_riot_vencidas();
select is((select count(*)::int from pg_temp.avisos(6)), 2, 'Otro intento fallido, otro aviso');

-- ---------------------------------------------------------------------------
-- Riot: vinculada
-- ---------------------------------------------------------------------------

set local role service_role;
select throws_ok($$select pg_temp.vincular(8, 'n-8')$$, 'P0001',
  'La verificación ya no está pendiente', 'Sin verificación no se vincula con ícono');
select throws_ok($$select pg_temp.vincular(7, 'n-7')$$, 'P0001',
  'La verificación ya no está pendiente', 'Ni sin comprobarla');
reset role;
update privado.verificaciones_riot set comprobaciones = 1 where perfil_id = pg_temp.u(7);
set local role service_role;
select throws_ok($$select pg_temp.vincular(7, 'n-otra')$$, 'P0001',
  'La verificación ya no está pendiente', 'Ni una cuenta distinta de la pedida');
select lives_ok($$select pg_temp.vincular(7, 'n-7')$$, 'Vincula la que comprobó');
select lives_ok($$select pg_temp.vincular(8, 'n-8', 'rso')$$, 'RSO no usa ícono');
select lives_ok($$select pg_temp.vincular(8, 'n-8', 'rso')$$, 'Actualiza sus datos');
reset role;
select results_eq('select pg_temp.avisos(7)', $$values ('riot_vinculada Nombre#LAN')$$,
  'Avisa que se vinculó');
select results_eq('select pg_temp.avisos(8)', $$values ('riot_vinculada Nombre#LAN')$$,
  'Actualizar datos no avisa otra vez');

-- ---------------------------------------------------------------------------
-- Datos válidos, borrado y anonimización
-- ---------------------------------------------------------------------------

select throws_ok($$insert into public.notificaciones (perfil_id, tipo)
  values (pg_temp.u(2), 'riot_vinculada')$$, '23514', null, 'Riot lleva su Riot ID');
select throws_ok($$insert into public.notificaciones (perfil_id, tipo, riot_id)
  values (pg_temp.u(2), 'invitacion_equipo', 'Nombre#LAN')$$, '23514', null,
  'Una invitación lleva su invitación y nada más');
select throws_ok($$insert into public.notificaciones (perfil_id, tipo, riot_id)
  values (pg_temp.u(2), 'otro', 'Nombre#LAN')$$, '23514', null, 'Solo tipos conocidos');

update public.notificaciones set creado_en = now() - interval '91 days'
where perfil_id = pg_temp.u(2);
update public.notificaciones set creado_en = now() - interval '89 days'
where perfil_id = pg_temp.u(3);
select lives_ok('select privado.borrar_notificaciones_viejas()', 'Borra las viejas');
select is_empty('select pg_temp.avisos(2)', 'Con más de 90 días se borran');
select isnt_empty('select pg_temp.avisos(3)', 'Con menos se conservan');
select isnt_empty('select 1 from public.invitaciones_equipos where perfil_id = pg_temp.u(2)',
  'La invitación es historial y se queda');

select results_eq(
  $$select schedule, command from cron.job
    where active and jobname in ('cerrar_verificaciones_riot', 'borrar_notificaciones')
    order by jobname$$,
  $$values ('0 9 * * *', 'select privado.borrar_notificaciones_viejas()'),
    ('* * * * *', 'select privado.cerrar_verificaciones_riot_vencidas()')$$,
  'Las tareas están programadas');

select pg_temp.verificar(3, 'n-3');
update privado.verificaciones_riot set vence_en = now() where perfil_id = pg_temp.u(3);
set local role service_role;
select lives_ok('select public.anonimizar_perfil(pg_temp.u(3))', 'Anonimiza a 3');
reset role;
select is((select estado from public.invitaciones_equipos where id = pg_temp.invitacion(3)),
  'cancelada', 'Su invitación se cancela');
select privado.cerrar_verificaciones_riot_vencidas();
select is_empty('select pg_temp.avisos(3)', 'Anonimizar borra sus avisos y no llegan más');
set local role service_role;
select lives_ok('select public.anonimizar_perfil(pg_temp.u(5))',
  'Anonimiza a 5, con una verificación fallida');
reset role;
select is_empty('select pg_temp.avisos(5)', 'También borra sus avisos de Riot');
select isnt_empty('select pg_temp.avisos(4)', 'Los de otros se quedan');
select throws_ok($$insert into public.invitaciones_equipos
    (equipo_id, perfil_id, tipo, creado_por)
  values (pg_temp.equipo(), pg_temp.u(3), 'staff', pg_temp.u(1))$$,
  'P0001', 'El perfil no existe', 'Nadie invita a un perfil anonimizado');

select pg_temp.como(1);
select lives_ok('select pg_temp.invitar(8)', 'Invita a 8');
select lives_ok('select public.disolver_equipo(pg_temp.equipo())', 'Disuelve el equipo');
reset role;
select results_eq('select pg_temp.avisos(8)',
  $$values ('riot_vinculada Nombre#LAN'), ('invitacion_equipo leida')$$,
  'Disolver el equipo marca el aviso como leído');

select * from finish();
rollback;
