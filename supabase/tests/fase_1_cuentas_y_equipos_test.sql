begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Usuarios 1..14; el 1 es capitán, el 2 admin.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

-- Cambia al rol de un usuario; sin número, a anónimo.
create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(p_slug text) returns bigint language sql stable as
$$ select id from public.equipos where slug = p_slug $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'u' || n || '@prueba.test' from generate_series(1, 15) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'usuario' || n from generate_series(1, 14) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');

-- ---------------------------------------------------------------------------
-- Estructura
-- ---------------------------------------------------------------------------

select is_empty($$
  select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'privado') and c.relkind = 'r' and not c.relrowsecurity
$$, 'Todas las tablas tienen RLS');

select is_empty($$
  select conname from pg_constraint c join pg_namespace n on n.oid = c.connamespace
  where n.nspname in ('public', 'privado') and c.contype = 'f'
    and (c.confdeltype = 'c' or c.confupdtype = 'c')
$$, 'Ninguna FK usa cascada');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
$$, 'No hay SECURITY DEFINER en public');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privado') and has_function_privilege('anon', p.oid, 'execute')
$$, 'Anónimo no ejecuta ninguna función');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado'
    and p.proname in ('exigir_perfil', 'bloquear_equipo', 'bloquear_equipo_como_capitan',
      'abrir_membresia', 'cerrar_membresia', 'soltar_cuenta_riot',
      'vincular_cuenta_riot', 'anonimizar_perfil')
    and has_function_privilege('authenticated', p.oid, 'execute')
$$, 'Un usuario no ejecuta las funciones internas ni las del servidor');

select is_empty($$
  select t.t, r.r, p.p
  from (values ('public.rangos'), ('public.cuentas_riot'), ('public.equipos'),
    ('public.jugadores_equipos'), ('public.invitaciones_equipos'),
    ('privado.roles_plataforma'), ('privado.auditoria')) t (t)
  cross join (values ('anon'), ('authenticated')) r (r)
  cross join (values ('insert'), ('update'), ('delete'), ('truncate')) p (p)
  where has_table_privilege(r.r, t.t, p.p)
$$, 'El cliente no escribe directo');

select is((select count(*)::int from public.rangos), 31, 'Hay 31 rangos');

-- ---------------------------------------------------------------------------
-- Anónimo
-- ---------------------------------------------------------------------------

select pg_temp.como();
select isnt_empty('select id from public.perfiles', 'Anónimo lee perfiles');
select lives_ok('select id from public.equipos', 'Anónimo lee equipos');
select throws_ok('select id from public.invitaciones_equipos', '42501', null,
  'Anónimo no lee invitaciones');
select throws_ok('select puuid from public.cuentas_riot', '42501', null,
  'Anónimo no lee puuid');
select throws_ok('select * from privado.roles_plataforma', '42501', null,
  'Anónimo no lee privado');
select throws_ok($$select public.crear_equipo('Equipo', 'equipo', 'titular', 'mid')$$,
  '42501', null, 'Anónimo no crea equipos');
reset role;

-- ---------------------------------------------------------------------------
-- Perfiles y privilegios
-- ---------------------------------------------------------------------------

select pg_temp.como(15);
select throws_ok($$select public.crear_equipo('Sin perfil', 'sin-perfil', 'titular', 'mid')$$,
  '42501', null, 'Sin perfil no se crea un equipo');
select throws_ok(format('insert into public.perfiles (id, nombre_usuario, edad_minima_confirmada_en) values (%L, %L, now())',
  pg_temp.u(99), 'otro'), '42501', null, 'No se crea el perfil de otro');
select throws_ok(format('insert into public.perfiles (id, nombre_usuario, edad_minima_confirmada_en) values (%L, %L, now())',
  pg_temp.u(15), 'USUARIO1'), '23505', null, 'El nombre no se repite aunque cambien mayúsculas');
select throws_ok(format('insert into public.perfiles (id, nombre_usuario, edad_minima_confirmada_en) values (%L, %L, now())',
  pg_temp.u(15), 'a b'), '23514', null, 'El nombre solo acepta caracteres válidos');
select lives_ok(format('insert into public.perfiles (id, nombre_usuario, edad_minima_confirmada_en) values (%L, %L, now())',
  pg_temp.u(15), 'usuario15'), 'Cada quien crea su perfil');
reset role;

select pg_temp.como(3);
update public.perfiles set nombre_usuario = 'robado' where id = pg_temp.u(4);
select is((select nombre_usuario from public.perfiles where id = pg_temp.u(4)), 'usuario4',
  'No se edita el perfil de otro');
select lives_ok(format('update public.perfiles set nombre_usuario = %L where id = %L',
  'nuevo3', pg_temp.u(3)), 'Cada quien edita su nombre');
select throws_ok(format('update public.perfiles set id = %L where id = %L',
  pg_temp.u(99), pg_temp.u(3)), '42501', null, 'No se cambia el id');
select throws_ok('update public.perfiles set anonimizado_en = now()', '42501', null,
  'No se cambia anonimizado_en');
select throws_ok(format('delete from public.perfiles where id = %L', pg_temp.u(3)),
  '42501', null, 'No se borra un perfil');
select throws_ok(format(
  'insert into privado.roles_plataforma (perfil_id, rol) values (%L, %L)',
  pg_temp.u(3), 'admin'), '42501', null, 'Un usuario no se hace admin');
select throws_ok('select * from privado.auditoria', '42501', null,
  'Un usuario no lee la auditoría');
select is(privado.es_admin(), false, 'Un usuario normal no es admin');
reset role;

select pg_temp.como(2);
select is(privado.es_admin(), true, 'El admin es admin');
select throws_ok('select * from privado.roles_plataforma', '42501', null,
  'Ni el admin lee la tabla de roles');
reset role;

-- ---------------------------------------------------------------------------
-- Equipos, invitaciones y capitanía
-- ---------------------------------------------------------------------------

select pg_temp.como(1);
select lives_ok($$select public.crear_equipo(' Lobos ', 'lobos', 'titular', 'mid')$$,
  'Un usuario crea un equipo');
select is((select nombre from public.equipos where slug = 'lobos'), 'Lobos',
  'El nombre se guarda sin espacios');
select is((select perfil_id from public.jugadores_equipos
  where equipo_id = pg_temp.equipo('lobos') and es_capitan and salida_en is null),
  pg_temp.u(1), 'Quien crea es capitán');
select throws_ok($$select public.crear_equipo('LOBOS', 'lobos-2', 'titular', 'mid')$$,
  '23505', null, 'El nombre de equipo no se repite');
select throws_ok($$select public.crear_equipo('Otro', 'Mal Slug', 'titular', 'mid')$$,
  '23514', null, 'El slug se valida');
select throws_ok($$select public.crear_equipo('Otro', 'otro', 'titular')$$,
  '23514', null, 'Un titular necesita rol de juego');
select throws_ok($$update public.equipos set nombre = 'x'$$, '42501', null,
  'Ni el capitán edita la tabla directo');
select throws_ok(format('select public.invitar_jugador(%s, %L, %L, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(1), 'suplente', 'top'), 'P0001',
  'El jugador ya está en el equipo', 'No se invita a un miembro');
select throws_ok(format('select public.invitar_jugador(%s, %L, %L, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(99), 'suplente', 'top'), 'P0001',
  'El jugador no existe', 'No se invita a quien no existe');
select lives_ok(format('select public.invitar_jugador(%s, %L, %L, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(n), 'titular', 'top'), 'Invita a ' || n)
from generate_series(3, 8) n;
select throws_ok(format('select public.invitar_jugador(%s, %L, %L, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(3), 'titular', 'top'), '23505', null,
  'No hay dos invitaciones pendientes iguales');
select is((select count(*)::int from public.invitaciones_equipos), 6,
  'El capitán ve las invitaciones de su equipo');
reset role;

select pg_temp.como(9);
select is_empty('select id from public.invitaciones_equipos', 'Un tercero no ve invitaciones');
select throws_ok(format('select public.invitar_jugador(%s, %L, %L, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(9), 'titular', 'top'), '42501', null,
  'Quien no es capitán no invita');
reset role;

-- Las invitaciones se responden por id; se guardan para poder usarlas como otro usuario.
create temp table inv as select id, perfil_id from public.invitaciones_equipos;
grant select on inv to authenticated;

select pg_temp.como(9);
select throws_ok(format('select public.responder_invitacion(%s, true)', id), 'P0001',
  'La invitación no existe', 'No se responde la invitación de otro')
from inv where perfil_id = pg_temp.u(3);
select throws_ok(format('select public.cancelar_invitacion(%s)', id), 'P0001',
  'La invitación no existe', 'No se cancela la invitación de otro equipo')
from inv where perfil_id = pg_temp.u(3);
reset role;

select pg_temp.como(3);
select is((select count(*)::int from public.invitaciones_equipos), 1,
  'El invitado ve solo la suya');
select lives_ok(format('select public.responder_invitacion(%s, true)', id), 'Acepta 3')
from inv where perfil_id = pg_temp.u(3);
select throws_ok(format('select public.responder_invitacion(%s, true)', id), 'P0001',
  'La invitación ya no está pendiente', 'No se responde dos veces')
from inv where perfil_id = pg_temp.u(3);
reset role;

select pg_temp.como(4);
select lives_ok(format('select public.responder_invitacion(%s, true)', id), 'Acepta 4')
from inv where perfil_id = pg_temp.u(4);
reset role;
select pg_temp.como(5);
select lives_ok(format('select public.responder_invitacion(%s, true)', id), 'Acepta 5')
from inv where perfil_id = pg_temp.u(5);
reset role;
select pg_temp.como(6);
select lives_ok(format('select public.responder_invitacion(%s, true)', id), 'Acepta 6')
from inv where perfil_id = pg_temp.u(6);
reset role;
select pg_temp.como(7);
select throws_ok(format('select public.responder_invitacion(%s, true)', id), 'P0001',
  'El equipo ya tiene 5 jugadores de tipo titular', 'No hay sexto titular')
from inv where perfil_id = pg_temp.u(7);
select is((select estado from public.invitaciones_equipos where perfil_id = pg_temp.u(7)),
  'pendiente', 'Si falla, la invitación sigue pendiente');
select lives_ok(format('select public.responder_invitacion(%s, false)', id), 'Rechaza 7')
from inv where perfil_id = pg_temp.u(7);
reset role;

select is_empty($$select 1 from public.jugadores_equipos where perfil_id = pg_temp.u(7)$$,
  'Rechazar no agrega al equipo');

select pg_temp.como(1);
select lives_ok(format('select public.cancelar_invitacion(%s)', id), 'El capitán cancela')
from inv where perfil_id = pg_temp.u(8);
select lives_ok(format('select public.cambiar_rol_jugador(%s, %L, %L, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(3), 'suplente', 'adc'), 'Cambia el rol de 3');
select is((select count(*)::int from public.jugadores_equipos
  where perfil_id = pg_temp.u(3)), 2, 'Cambiar de rol conserva la fila anterior');
select throws_ok(format('select public.retirar_jugador(%s, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(1)), 'P0001', null, 'El capitán no se retira a sí mismo');
select throws_ok(format('select public.salir_equipo(%s)', pg_temp.equipo('lobos')),
  'P0001', 'Pasa la propiedad antes de salir', 'El propietario no sale sin pasar la propiedad');
select lives_ok(format('select public.retirar_jugador(%s, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(4)), 'El capitán retira a 4');
select throws_ok(format('select public.transferir_propiedad(%s, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(9)), 'P0001', 'El jugador no está en el equipo',
  'No se pasa a alguien de fuera');
select lives_ok(format('select public.transferir_propiedad(%s, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(5)), 'Pasa la propiedad a 5');
select throws_ok(format('select public.invitar_jugador(%s, %L, %L, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(9), 'staff', null), '42501', null,
  'El expropietario ya no invita');
select lives_ok(format('select public.salir_equipo(%s)', pg_temp.equipo('lobos')),
  'El expropietario ya puede salir');
reset role;

select is((select array_agg(perfil_id) from public.jugadores_equipos
  where equipo_id = pg_temp.equipo('lobos') and cargo = 'propietario' and salida_en is null),
  array[pg_temp.u(5)], 'Hay un solo propietario');
select throws_ok(format(
  'insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, cargo, creado_por)
   values (%s, %L, %L, %L, %L)',
  pg_temp.equipo('lobos'), pg_temp.u(9), 'staff', 'propietario', pg_temp.u(9)), '23505', null,
  'La base impide un segundo propietario');

-- Varios equipos por jugador.
select pg_temp.como(6);
select lives_ok($$select public.crear_equipo('Pumas', 'pumas', 'titular', 'adc')$$,
  'Un jugador puede estar en varios equipos');
reset role;

-- ---------------------------------------------------------------------------
-- Logos
-- ---------------------------------------------------------------------------

create function pg_temp.ruta(p_slug text, p_ext text default 'png') returns text
language sql stable as $$
  select pg_temp.equipo(p_slug) || '/11111111-1111-1111-1111-111111111111.' || p_ext
$$;

select pg_temp.como(6);
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)',
  'logos', pg_temp.ruta('lobos')), '42501', null, 'No se sube a la carpeta de otro equipo');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)',
  'logos', pg_temp.ruta('pumas', 'svg')), '42501', null, 'No se sube SVG');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)',
  'logos', pg_temp.equipo('pumas') || '/../' || pg_temp.ruta('lobos')), '42501', null,
  'No se sube con una ruta rara');
select throws_ok(format('select public.actualizar_logo_equipo(%s, %L)',
  pg_temp.equipo('pumas'), pg_temp.ruta('pumas')), 'P0001', 'El archivo del logo no existe',
  'El archivo debe existir');
select lives_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)',
  'logos', pg_temp.ruta('pumas')), 'El capitán sube a su carpeta');
select lives_ok(format('select public.actualizar_logo_equipo(%s, %L)',
  pg_temp.equipo('pumas'), pg_temp.ruta('pumas')), 'El capitán pone su logo');
reset role;

select pg_temp.como(5);
select throws_ok(format('select public.actualizar_logo_equipo(%s, %L)',
  pg_temp.equipo('lobos'), pg_temp.ruta('pumas')), '23514', null,
  'No se usa el archivo de otro equipo');
select throws_ok(format('select public.actualizar_logo_equipo(%s)', pg_temp.equipo('pumas')),
  '42501', null, 'No se quita el logo de otro equipo');
select throws_ok(format('select public.quitar_logo_equipo(%s, %L)',
  pg_temp.equipo('pumas'), 'x'), '42501', null, 'Solo un admin modera logos');
reset role;

select pg_temp.como(2);
select throws_ok(format('select public.quitar_logo_equipo(%s, %L)',
  pg_temp.equipo('pumas'), ' '), 'P0001', 'El motivo es obligatorio', 'Moderar exige motivo');
select lives_ok(format('select public.quitar_logo_equipo(%s, %L)',
  pg_temp.equipo('pumas'), 'Ofensivo'), 'El admin quita el logo');
reset role;

select is((select logo_ruta from public.equipos where slug = 'pumas'), null,
  'El logo quedó quitado');
select results_eq(
  $$select actor_id, accion, motivo from privado.auditoria where tabla = 'equipos'$$,
  $$values (pg_temp.u(2), 'quitar_logo', 'Ofensivo')$$, 'Quedó auditado');
select throws_ok('delete from privado.auditoria', 'P0001', null, 'La auditoría no se borra');
select throws_ok($$update privado.auditoria set motivo = 'x'$$, 'P0001', null,
  'La auditoría no se edita');

-- ---------------------------------------------------------------------------
-- Cuentas de Riot
-- ---------------------------------------------------------------------------

select pg_temp.como(10);
select throws_ok(format('select public.vincular_cuenta_riot(%L, %L, %L, %L, %L, %L)',
  pg_temp.u(10), 'p-1', 'Nombre', 'LAN', 'LAN', 'rso'), '42501', null,
  'El usuario no verifica su propia cuenta');
reset role;

set local role service_role;
select lives_ok(format('select public.vincular_cuenta_riot(%L, %L, %L, %L, %L, %L, 5::smallint)',
  pg_temp.u(10), 'p-1', 'Nombre', 'LAN', 'LAN', 'rso'), 'El servidor vincula');
select lives_ok(format('select public.vincular_cuenta_riot(%L, %L, %L, %L, %L, %L, 6::smallint)',
  pg_temp.u(10), 'p-1', 'Nombre2', 'LAN', 'LAN', 'rso'), 'El servidor actualiza datos');
select throws_ok(format('select public.vincular_cuenta_riot(%L, %L, %L, %L, %L, %L)',
  pg_temp.u(11), 'p-1', 'Nombre', 'LAN', 'LAN', 'rso'), 'P0001',
  'Esa cuenta de Riot ya está vinculada a otro perfil', 'Una cuenta, un perfil');
select throws_ok(format('select public.vincular_cuenta_riot(%L, %L, %L, %L, %L, %L)',
  pg_temp.u(10), 'p-2', 'Nombre', 'LAN', 'LAN', 'rso'), '23505', null,
  'Un perfil, una cuenta');
select throws_ok(format('select public.vincular_cuenta_riot(%L, %L, %L, %L, %L, %L)',
  pg_temp.u(11), 'p-3', 'Nombre', 'XX1', 'XX', 'rso'), '23503', null,
  'Solo servidores que existen');
select throws_ok('insert into public.equipos (nombre, slug, creado_por) values (null, null, null)',
  '42501', null, 'El servidor tampoco escribe directo');
reset role;

select is((select count(*)::int from privado.auditoria
  where accion = 'vincular' and actor_id = pg_temp.u(10)), 1,
  'Actualizar datos no se audita como vínculo');

select pg_temp.como(11);
select results_eq('select nombre_juego, rango_id::int from public.cuentas_riot
  where perfil_id = pg_temp.u(10)',
  $$values ('Nombre2', 6)$$, 'El Riot ID y el rango son públicos');
select throws_ok('select puuid from public.cuentas_riot', '42501', null,
  'Un usuario no lee puuid');
select throws_ok('select public.desvincular_cuenta_riot((select c.id from public.cuentas_riot c where c.perfil_id = (select auth.uid())))', 'P0001', null,
  'No se desvincula lo que no se tiene');
reset role;

select pg_temp.como(10);
select lives_ok('select public.desvincular_cuenta_riot((select c.id from public.cuentas_riot c where c.perfil_id = (select auth.uid())))', 'El dueño desvincula');
select is_empty($$select id from public.cuentas_riot where nombre_juego = 'Nombre2'$$,
  'Una cuenta suelta no es pública');
reset role;

set local role service_role;
select lives_ok(format('select public.vincular_cuenta_riot(%L, %L, %L, %L, %L, %L)',
  pg_temp.u(11), 'p-1', 'Nombre', 'LAN', 'LAN', 'rso'), 'Suelta, otro la puede vincular');
reset role;

-- ---------------------------------------------------------------------------
-- Anonimización y disolución
-- ---------------------------------------------------------------------------

select throws_ok(format('delete from auth.users where id = %L', pg_temp.u(11)), '23503', null,
  'No se borra un usuario con perfil');

select pg_temp.como(11);
select throws_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(12)), '42501', null,
  'Un usuario no anonimiza a otro');
reset role;

select pg_temp.como(5);
select lives_ok(format('select public.invitar_jugador(%s, %L, %L, null)',
  pg_temp.equipo('lobos'), pg_temp.u(n), 'staff'), 'Invita staff a ' || n)
from generate_series(11, 12) n;
reset role;
create temp table inv2 as
  select id, perfil_id from public.invitaciones_equipos where estado = 'pendiente';
grant select on inv2 to authenticated;

set local role service_role;
select throws_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(5)), 'P0001',
  'Pasa la propiedad o disuelve tus equipos antes', 'Un propietario no se anonimiza');
select lives_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(11)), 'Anonimiza a 11');
select lives_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(2)),
  'Anonimiza al admin');
select lives_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(3)),
  'Anonimiza a un miembro');
reset role;

select matches((select nombre_usuario from public.perfiles where id = pg_temp.u(11)),
  '^eliminado_', 'El nombre ya no identifica');
select is_empty($$select 1 from public.cuentas_riot where perfil_id = pg_temp.u(11)$$,
  'La cuenta de Riot queda suelta');
select is_empty($$select 1 from public.jugadores_equipos
  where perfil_id = pg_temp.u(3) and salida_en is null$$, 'El miembro sale de sus equipos');
select isnt_empty($$select 1 from public.jugadores_equipos where perfil_id = pg_temp.u(3)$$,
  'Su historial se conserva');

select pg_temp.como(2);
select is(privado.es_admin(), false, 'Un admin anonimizado pierde el rol');
reset role;

select pg_temp.como(11);
select throws_ok(format('select public.responder_invitacion(%s, true)', id), '42501', null,
  'Un token viejo no sirve tras anonimizar')
from inv2 where perfil_id = pg_temp.u(11);
update public.perfiles set nombre_usuario = 'regreso' where id = pg_temp.u(11);
select matches((select nombre_usuario from public.perfiles where id = pg_temp.u(11)),
  '^eliminado_', 'Un token viejo no recupera el nombre');
reset role;

select pg_temp.como(5);
select lives_ok(format('select public.disolver_equipo(%s)', pg_temp.equipo('lobos')),
  'El capitán disuelve');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)',
  'logos', pg_temp.ruta('lobos')), '42501', null, 'Un equipo disuelto no recibe logos');
reset role;

select pg_temp.como(12);
select throws_ok(format('select public.responder_invitacion(%s, true)', id), 'P0001',
  'El equipo no existe o está disuelto', 'No se entra a un equipo disuelto')
from inv2 where perfil_id = pg_temp.u(12);
select lives_ok($$select public.crear_equipo('Lobos', 'lobos-nuevo', 'titular', 'mid')$$,
  'El nombre de un equipo disuelto se puede usar');
reset role;

select is_empty($$select 1 from public.jugadores_equipos
  where equipo_id = pg_temp.equipo('lobos') and salida_en is null$$,
  'Disolver cierra el roster');

select * from finish();
rollback;
