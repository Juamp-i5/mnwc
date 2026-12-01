begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos a..e: sus 5 titulares son los usuarios 11..15, 21..25,
-- 31..35, 41..45 y 51..55; el primero es el capitán. El equipo a tiene además
-- dos suplentes (16 con cuenta de Riot y 17 sin ella) y a 18 de staff; c, al
-- suplente 3, en Hierro IV; e, a 4 de staff.
-- El 1 es un usuario normal y el 2, admin.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0004-' || lpad(n::text, 12, '0'))::uuid $$;

-- Cambia al rol de un usuario; sin número, a anónimo.
create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(p_letra text) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-inscrito-' || p_letra $$;

-- Definer: también encuentra los que el rol no ve.
create function pg_temp.torneo(p_slug text) returns bigint
language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-ins-' || p_slug $$;

create function pg_temp.inscribir(p_slug text, p_letra text) returns bigint language sql as
$$ select public.inscribir_equipo(pg_temp.torneo(p_slug), pg_temp.equipo(p_letra)) $$;

-- La inscripción más reciente del equipo en el torneo. Definer: la usan todos.
create function pg_temp.inscripcion(p_slug text, p_letra text) returns bigint
language sql stable security definer as $$
  select id from public.inscripciones
  where torneo_id = pg_temp.torneo(p_slug) and equipo_id = pg_temp.equipo(p_letra)
  order by id desc limit 1 $$;

-- Datos que espera editar_torneo, a partir de lo guardado.
create function pg_temp.editado(p_slug text, p_cambios jsonb) returns jsonb
language sql stable as $$
  select to_jsonb(t) || p_cambios from public.torneos t
  where t.id = pg_temp.torneo(p_slug) $$;

create function pg_temp.editar(p_slug text, p_cambios jsonb) returns void language sql as
$$ select public.editar_torneo(pg_temp.torneo(p_slug), pg_temp.editado(p_slug, p_cambios)) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'ins' || n || '@prueba.test' from generate_series(1, 55) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_ins' || n from generate_series(1, 55) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');

insert into public.equipos (nombre, slug, creado_por)
select 'Prueba inscrito ' || l, 'prueba-inscrito-' || l, pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c', 'd', 'e']) with ordinality x (l, i);

insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(l), pg_temp.u(i::int * 10 + r::int), 'titular', rol, r = 1,
  case when r = 1 then 'propietario' end,
  pg_temp.u(i::int * 10 + 1)
from unnest(array['a', 'b', 'c', 'd', 'e']) with ordinality x (l, i)
cross join unnest(array['top', 'jungla', 'mid', 'adc', 'support']) with ordinality y (rol, r);
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, creado_por)
values
  (pg_temp.equipo('a'), pg_temp.u(16), 'suplente', 'mid', pg_temp.u(11)),
  (pg_temp.equipo('a'), pg_temp.u(17), 'suplente', 'top', pg_temp.u(11)),
  (pg_temp.equipo('a'), pg_temp.u(18), 'staff', 'coach', pg_temp.u(11)),
  (pg_temp.equipo('c'), pg_temp.u(3), 'suplente', 'mid', pg_temp.u(31)),
  (pg_temp.equipo('e'), pg_temp.u(4), 'staff', null, pg_temp.u(51));

-- Los titulares, 16 y 18, en Oro IV (13).
insert into public.cuentas_riot (perfil_id, puuid, nombre_juego, etiqueta, region, rango_id,
  rango_actualizado_en, verificada_en, metodo_verificacion, creado_por)
select pg_temp.u(n), 'prueba-ins-' || n, 'Ins' || n, 'LAN', 'LAN', 13,
  '2026-01-01', now(), 'icono', pg_temp.u(n)
from generate_series(11, 55) n where n <> 17;
insert into public.cuentas_riot (perfil_id, puuid, nombre_juego, etiqueta, region, rango_id,
  rango_actualizado_en, verificada_en, metodo_verificacion, creado_por)
values (pg_temp.u(3), 'prueba-ins-3', 'Ins3', 'LAN', 'LAN', 1, now(), now(), 'icono', pg_temp.u(3));

-- Torneo publicado con la inscripción abierta y cupo de 4, con los cambios que
-- se pidan.
create function pg_temp.abrir(p_slug text, p_cambios jsonb default '{}') returns void
language sql as $$
  insert into public.torneos (nombre, slug, formato, rango_min_id, rango_max_id, tipo_horario,
    inscripcion_abre_en, inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos,
    cuota_centavos, tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
  select 'Torneo ' || p_slug, 'prueba-ins-' || p_slug, 'suizo', d.rango_min_id, d.rango_max_id,
    'fijo', d.inscripcion_abre_en, d.inscripcion_cierra_en, now() + interval '9 days', 4, 4,
    d.cuota_centavos, 'fija', 100000, d.estado, d.publicado_en, pg_temp.u(2)
  from jsonb_populate_record(null::public.torneos, jsonb_build_object(
    'inscripcion_abre_en', now() - interval '1 day',
    'inscripcion_cierra_en', now() + interval '1 day',
    'cuota_centavos', 0, 'estado', 'publicado', 'publicado_en', now()) || p_cambios) d;
  insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
  values (pg_temp.torneo(p_slug), 1, 10000, pg_temp.u(2));
$$;

select pg_temp.abrir('copa');
select pg_temp.abrir('liga');
select pg_temp.abrir('borrador', '{"estado": "borrador", "publicado_en": null}');
select pg_temp.abrir('curso', '{"estado": "en_curso"}');
select pg_temp.abrir('cancelado', '{"estado": "cancelado"}');
select pg_temp.abrir('pago', '{"cuota_centavos": 100}');
select pg_temp.abrir('pronto', jsonb_build_object('inscripcion_abre_en', now() + interval '1 second'));
select pg_temp.abrir('cerrado', jsonb_build_object('inscripcion_cierra_en', now()));
select pg_temp.abrir('justo', jsonb_build_object('inscripcion_abre_en', now()));
select pg_temp.abrir('oro', '{"rango_min_id": 13, "rango_max_id": 13}');
select pg_temp.abrir('alto', '{"rango_min_id": 14}');
select pg_temp.abrir('bajo', '{"rango_max_id": 12}');

-- ---------------------------------------------------------------------------
-- Estructura
-- ---------------------------------------------------------------------------

select is_empty($$
  select t.t, r.r, p.p
  from (values ('public.inscripciones'), ('public.inscripciones_jugadores')) t (t)
  cross join (values ('anon'), ('authenticated'), ('service_role')) r (r)
  cross join (values ('insert'), ('update'), ('delete'), ('truncate')) p (p)
  where has_table_privilege(r.r, t.t, p.p)
$$, 'Nadie escribe directo en inscripciones');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado'
    and p.proname in ('contar_inscritos', 'candidatos_inscripcion', 'cerrar_inscripciones',
      'exigir_inscripcion_abierta', 'bloquear_inscripcion', 'tiene_inscripcion_activa')
    and (has_function_privilege('authenticated', p.oid, 'execute')
      or has_function_privilege('anon', p.oid, 'execute'))
$$, 'Un usuario no ejecuta las funciones internas de inscripciones');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privado')
    and p.proname in ('inscribir_equipo', 'revisar_inscripcion', 'liberar_jugador',
      'cancelar_inscripcion', 'mis_inscripciones')
    and (has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('service_role', p.oid, 'execute'))
$$, 'Ni anónimo ni el servidor inscriben');

select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado' and p.proname in ('contar_inscritos', 'candidatos_inscripcion',
    'cerrar_inscripciones', 'bloquear_inscripcion', 'tiene_inscripcion_activa',
    'mis_inscripciones')), 6::bigint, 'Las funciones internas existen');

-- ---------------------------------------------------------------------------
-- Revisar antes de inscribir: quién entra y por qué no
-- ---------------------------------------------------------------------------

-- Jugador y problema, en orden.
create function pg_temp.revision(p_slug text, p_letra text) returns text language sql as $$
  select string_agg(right(nombre_usuario, 2) || ' ' || tipo || ' ' || coalesce(problema, 'ok'),
    ', ' order by nombre_usuario)
  from public.revisar_inscripcion(pg_temp.torneo(p_slug), pg_temp.equipo(p_letra)) $$;

select pg_temp.como(11);
select is(pg_temp.revision('copa', 'a'),
  '11 titular ok, 12 titular ok, 13 titular ok, 14 titular ok, 15 titular ok, '
  || '16 suplente ok, 17 suplente sin_cuenta',
  'El capitán ve quién entra; el staff no aparece');
select results_eq($$
  select rol_juego, rango_id, rango_actualizado_en
  from public.revisar_inscripcion(pg_temp.torneo('copa'), pg_temp.equipo('a'))
  where nombre_usuario = 'prueba_ins12'
$$, $$values ('jungla'::text, 13::smallint, '2026-01-01'::timestamptz)$$,
  'Con su rol, su rango y la fecha del rango');
select is(pg_temp.revision('oro', 'a') like '%11 titular ok%', true, 'Los límites de rango se incluyen');
select is(pg_temp.revision('alto', 'a') like '%11 titular rango_bajo%', true, 'Rango menor que el mínimo');
select is(pg_temp.revision('bajo', 'a') like '%11 titular rango_alto%', true, 'Rango mayor que el máximo');
select throws_ok($$select pg_temp.revision('borrador', 'a')$$, 'P0001',
  'Las inscripciones no están abiertas', 'Un borrador no se puede revisar');
select throws_ok($$select pg_temp.revision('ninguno', 'a')$$, 'P0001',
  'Las inscripciones no están abiertas', 'Uno que no existe tampoco');
reset role;

update public.cuentas_riot set rango_id = null where perfil_id = pg_temp.u(12);
select pg_temp.como(11);
select is(pg_temp.revision('copa', 'a') like '%12 titular ok%', true,
  'Sin clasificar entra si el torneo no limita el rango');
select is(pg_temp.revision('alto', 'a') like '%12 titular sin_rango%', true,
  'Sin clasificar no entra con rango mínimo');
select is(pg_temp.revision('bajo', 'a') like '%12 titular sin_rango%', true,
  'Sin clasificar no entra con rango máximo');
reset role;

select pg_temp.como();
select throws_ok($$select pg_temp.revision('copa', 'a')$$, '42501', null, 'Anónimo no revisa');
reset role;
select pg_temp.como(12);
select throws_ok($$select pg_temp.revision('copa', 'a')$$, '42501', null,
  'Un jugador que no es capitán no revisa');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.revision('copa', 'a')$$, '42501', null,
  'Un admin no revisa el equipo de otro');
reset role;

-- ---------------------------------------------------------------------------
-- Inscribir
-- ---------------------------------------------------------------------------

select pg_temp.como();
select throws_ok($$select pg_temp.inscribir('copa', 'a')$$, '42501', null, 'Anónimo no inscribe');
reset role;
select pg_temp.como(1);
select throws_ok($$select pg_temp.inscribir('copa', 'a')$$, '42501', null,
  'Un usuario no inscribe el equipo de otro');
reset role;
select pg_temp.como(12);
select throws_ok($$select pg_temp.inscribir('copa', 'a')$$, '42501', null,
  'Un jugador que no es capitán no inscribe');
reset role;
select pg_temp.como(21);
select throws_ok($$select pg_temp.inscribir('copa', 'a')$$, '42501', null,
  'El capitán de otro equipo no inscribe');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.inscribir('copa', 'a')$$, '42501', null,
  'Un admin no inscribe el equipo de otro');
reset role;

select pg_temp.como(11);
select throws_ok($$select public.inscribir_equipo(0, pg_temp.equipo('a'))$$, 'P0001',
  'El torneo no existe', 'El torneo debe existir');
select throws_ok($$select public.inscribir_equipo(pg_temp.torneo('copa'), 0)$$, 'P0001',
  'El equipo no existe o está disuelto', 'El equipo debe existir');
select throws_ok($$select pg_temp.inscribir('borrador', 'a')$$, 'P0001',
  'Las inscripciones no están abiertas', 'En un borrador no');
select throws_ok($$select pg_temp.inscribir('curso', 'a')$$, 'P0001',
  'Las inscripciones no están abiertas', 'En curso no');
select throws_ok($$select pg_temp.inscribir('cancelado', 'a')$$, 'P0001',
  'Las inscripciones no están abiertas', 'En uno cancelado no');
select throws_ok($$select pg_temp.inscribir('pronto', 'a')$$, 'P0001',
  'Las inscripciones no están abiertas', 'Antes de abrir no');
select throws_ok($$select pg_temp.inscribir('cerrado', 'a')$$, 'P0001',
  'Las inscripciones no están abiertas', 'En el instante del cierre ya no');
select throws_ok($$select pg_temp.inscribir('pago', 'a')$$, 'P0001',
  'Este torneo se inscribe con un pago', 'Inscribir sin pago falla');
select throws_ok($$select pg_temp.inscribir('alto', 'a')$$, 'P0001',
  'El equipo necesita 5 titulares que cumplan los requisitos', 'Sin titulares con rango no');

select lives_ok($$select pg_temp.inscribir('copa', 'a')$$, 'El capitán inscribe a su equipo');
select throws_ok($$select pg_temp.inscribir('copa', 'a')$$, 'P0001',
  'El equipo ya está inscrito', 'No se inscribe dos veces');
select lives_ok($$select pg_temp.inscribir('justo', 'a')$$,
  'En el instante de apertura sí, y en más de un torneo');
reset role;
-- Terminado, ya no ata a nadie.
update public.torneos set estado = 'finalizado' where id = pg_temp.torneo('justo');

select results_eq($$
  select capitan_id, estado, cancelada_en from public.inscripciones
  where id = pg_temp.inscripcion('copa', 'a')
$$, $$values (pg_temp.u(11), 'confirmada'::text, null::timestamptz)$$,
  'Sin cuota queda confirmada, a nombre del capitán');
select results_eq($$
  select j.jugador_id, j.torneo_id = pg_temp.torneo('copa'), c.perfil_id, j.tipo, j.rol_juego,
    j.rango_id, j.rango_actualizado_en, j.retirado_en
  from public.inscripciones_jugadores j join public.cuentas_riot c on c.id = j.cuenta_riot_id
  where j.inscripcion_id = pg_temp.inscripcion('copa', 'a') order by j.jugador_id
$$, $$
  select pg_temp.u(n), true, pg_temp.u(n), case when n = 16 then 'suplente' else 'titular' end,
    (array['top', 'jungla', 'mid', 'adc', 'support', 'mid'])[n - 10],
    case when n = 12 then null else 13::smallint end, '2026-01-01'::timestamptz,
    null::timestamptz
  from generate_series(11, 16) n
$$, 'La foto tiene a los que cumplen: sin el suplente sin cuenta ni el staff');

select pg_temp.como(31);
select is(pg_temp.revision('oro', 'c') like '%s3 suplente rango_bajo%', true,
  'El suplente no tiene el rango');
select lives_ok($$select pg_temp.inscribir('oro', 'c')$$, 'Un suplente que no cumple no lo impide');
reset role;
select is((select count(*) from public.inscripciones_jugadores
  where inscripcion_id = pg_temp.inscripcion('oro', 'c')
    and tipo = 'titular' and rango_id = 13), 5::bigint, 'Entran los 5 titulares');
select is((select count(*) from public.inscripciones_jugadores
  where inscripcion_id = pg_temp.inscripcion('oro', 'c')), 5::bigint,
  'El suplente sin el rango queda fuera');

-- ---------------------------------------------------------------------------
-- Avisos
-- ---------------------------------------------------------------------------

select results_eq($$
  select n.perfil_id, n.tipo, j.inscripcion_id, n.leida_en
  from public.notificaciones n
  join public.inscripciones_jugadores j on j.id = n.inscripcion_jugador_id
    and j.jugador_id = n.perfil_id
  where j.inscripcion_id = pg_temp.inscripcion('copa', 'a') order by n.perfil_id
$$, $$
  select pg_temp.u(n), 'inscripcion_torneo'::text, pg_temp.inscripcion('copa', 'a'),
    null::timestamptz
  from generate_series(12, 16) n
$$, 'Se avisa a cada jugador inscrito, menos al capitán');
select throws_ok($$insert into public.notificaciones (perfil_id, tipo)
  values (pg_temp.u(1), 'inscripcion_torneo')$$, '23514', null,
  'El aviso apunta a una inscripción');
select throws_ok(format($$insert into public.notificaciones
  (perfil_id, tipo, riot_id, inscripcion_jugador_id) values (%L, 'riot_fallida', 'A#LAN', %s)$$,
  pg_temp.u(1), (select max(id) from public.inscripciones_jugadores)), '23514', null,
  'Otro tipo no apunta a una inscripción');
select throws_ok(format($$insert into public.notificaciones
  (perfil_id, tipo, inscripcion_jugador_id) values (%L, 'inscripcion_torneo', %s)$$,
  pg_temp.u(1), (select inscripcion_jugador_id from public.notificaciones
    where perfil_id = pg_temp.u(12) limit 1)), '23505', null, 'Un aviso por jugador inscrito');

-- ---------------------------------------------------------------------------
-- Un jugador, un equipo por torneo (D4)
-- ---------------------------------------------------------------------------

-- El 12 también es titular de b, en lugar de 22, que queda de suplente con 16.
update public.jugadores_equipos set salida_en = clock_timestamp(), salida_por = pg_temp.u(22)
where perfil_id = pg_temp.u(22);
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, creado_por)
values
  (pg_temp.equipo('b'), pg_temp.u(12), 'titular', 'jungla', pg_temp.u(21)),
  (pg_temp.equipo('b'), pg_temp.u(16), 'suplente', 'mid', pg_temp.u(21)),
  (pg_temp.equipo('b'), pg_temp.u(22), 'suplente', 'top', pg_temp.u(21));

select pg_temp.como(21);
select is(pg_temp.revision('copa', 'b'),
  '12 titular ya_inscrito, 16 suplente ya_inscrito, 21 titular ok, 22 suplente ok, '
  || '23 titular ok, 24 titular ok, 25 titular ok', 'El capitán ve quién ya está inscrito');
select throws_ok($$select pg_temp.inscribir('copa', 'b')$$, 'P0001',
  'El equipo necesita 5 titulares que cumplan los requisitos',
  'Un titular inscrito con otro equipo no cuenta y un suplente no lo reemplaza');
select lives_ok($$select pg_temp.inscribir('liga', 'b')$$, 'En otro torneo sí');
reset role;

-- Los índices lo garantizan aunque el código falle.
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
values (pg_temp.torneo('copa'), pg_temp.equipo('b'), pg_temp.u(21));
create function pg_temp.forzar(p_jugador int, p_cuenta int, p_torneo text) returns void
language sql as $$
  insert into public.inscripciones_jugadores
    (inscripcion_id, torneo_id, jugador_id, cuenta_riot_id, tipo, rol_juego)
  select pg_temp.inscripcion('copa', 'b'), pg_temp.torneo(p_torneo), pg_temp.u(p_jugador),
    c.id, 'titular', 'mid'
  from public.cuentas_riot c where c.perfil_id = pg_temp.u(p_cuenta) $$;
select throws_ok($$select pg_temp.forzar(12, 22, 'copa')$$, '23505',
  'duplicate key value violates unique constraint "inscripciones_jugadores_jugador_uk"',
  'Un índice impide la misma persona');
select throws_ok($$select pg_temp.forzar(22, 12, 'copa')$$, '23505',
  'duplicate key value violates unique constraint "inscripciones_jugadores_cuenta_uk"',
  'Un índice impide la misma cuenta de Riot');
select throws_ok($$select pg_temp.forzar(52, 52, 'liga')$$, '23503', null,
  'El torneo del jugador es el de su inscripción');
select throws_ok($$insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
  values (pg_temp.torneo('copa'), pg_temp.equipo('b'), pg_temp.u(21))$$, '23505', null,
  'Un índice impide dos inscripciones activas del equipo');
select throws_ok($$update public.inscripciones set estado = 'cancelada'
  where id = pg_temp.inscripcion('copa', 'b')$$, '23514', null,
  'Cancelada lleva su fecha');
select throws_ok($$update public.inscripciones set cancelada_en = now()
  where id = pg_temp.inscripcion('copa', 'b')$$, '23514', null,
  'Confirmada no lleva fecha de cancelación');
select throws_ok($$update public.inscripciones_jugadores set tipo = 'staff'
  where inscripcion_id = pg_temp.inscripcion('copa', 'a')$$, '23514', null,
  'El staff no entra en la foto');
delete from public.inscripciones where id = pg_temp.inscripcion('copa', 'b');

-- ---------------------------------------------------------------------------
-- Cupo (D5)
-- ---------------------------------------------------------------------------

update public.torneos set cupo_equipos = 4 where id = pg_temp.torneo('liga');
select pg_temp.como(31);
select lives_ok($$select pg_temp.inscribir('liga', 'c')$$, 'Segundo lugar');
reset role;
select pg_temp.como(41);
select lives_ok($$select pg_temp.inscribir('liga', 'd')$$, 'Tercer lugar');
reset role;
select pg_temp.como(51);
select lives_ok($$select pg_temp.inscribir('liga', 'e')$$, 'El último lugar se puede ocupar');
reset role;
-- 12, 16 y 22 ya están en liga con b: se quitan para que solo falle el cupo.
update public.inscripciones_jugadores set retirado_en = now()
where torneo_id = pg_temp.torneo('liga') and jugador_id in (pg_temp.u(12), pg_temp.u(16), pg_temp.u(22));
select pg_temp.como(11);
select throws_ok($$select pg_temp.inscribir('liga', 'a')$$, 'P0001', 'Ya no hay lugares',
  'No se supera el cupo');
reset role;

-- ---------------------------------------------------------------------------
-- Quién lee
-- ---------------------------------------------------------------------------

-- Inscripciones y jugadores visibles del torneo.
create function pg_temp.visibles(p_torneo_id bigint) returns text language sql stable as $$
  select (select count(*) from public.inscripciones where torneo_id = p_torneo_id) || ' '
    || (select count(*) from public.inscripciones_jugadores where torneo_id = p_torneo_id) $$;

select pg_temp.como();
select is(pg_temp.visibles(pg_temp.torneo('copa')), '1 6', 'Anónimo lee las confirmadas');
reset role;

-- ---------------------------------------------------------------------------
-- Un equipo inscrito no se disuelve; salir sí se puede
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select throws_ok($$select public.disolver_equipo(pg_temp.equipo('a'))$$, 'P0001',
  'El equipo está inscrito en un torneo que no ha terminado', 'Un equipo inscrito no se disuelve');
reset role;
select pg_temp.como(16);
select lives_ok($$select public.salir_equipo(pg_temp.equipo('a'))$$, 'Salir del equipo sí se puede');
reset role;
select is((select count(*) from public.inscripciones_jugadores
  where inscripcion_id = pg_temp.inscripcion('copa', 'a') and retirado_en is null), 6::bigint,
  'La foto del roster se conserva');
select pg_temp.como(11);
select lives_ok($$select public.transferir_propiedad(pg_temp.equipo('a'), pg_temp.u(13))$$,
  'La propiedad se puede pasar');
reset role;
select is((select capitan_id from public.inscripciones where id = pg_temp.inscripcion('copa', 'a')),
  pg_temp.u(11), 'La inscripción conserva al capitán que inscribió');

-- ---------------------------------------------------------------------------
-- La cuenta de Riot queda fija mientras está inscrita
-- ---------------------------------------------------------------------------

select pg_temp.como(14);
select throws_ok($$select public.desvincular_cuenta_riot((select c.id from public.cuentas_riot c where c.perfil_id = (select auth.uid())))$$, 'P0001',
  'La cuenta está inscrita en un torneo que no ha terminado',
  'No se desvincula una cuenta inscrita');
reset role;
select is((select perfil_id from public.cuentas_riot where puuid = 'prueba-ins-14'), pg_temp.u(14),
  'La cuenta sigue vinculada');
select pg_temp.como(18);
select lives_ok($$select public.desvincular_cuenta_riot((select c.id from public.cuentas_riot c where c.perfil_id = (select auth.uid())))$$, 'El staff sí desvincula la suya');
reset role;
set local role service_role;
select throws_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(14)), 'P0001',
  'La cuenta está inscrita en un torneo que no ha terminado',
  'No se anonimiza a un jugador inscrito');
reset role;

-- ---------------------------------------------------------------------------
-- Liberar a un jugador: solo un admin, con motivo
-- ---------------------------------------------------------------------------

create function pg_temp.liberar(n int, p_motivo text default ' No quería ') returns void
language sql as $$
  select public.liberar_jugador(pg_temp.inscripcion('copa', 'a'), pg_temp.u(n), p_motivo) $$;

select pg_temp.como();
select throws_ok($$select pg_temp.liberar(14)$$, '42501', null, 'Anónimo no libera');
reset role;
select pg_temp.como(14);
select throws_ok($$select pg_temp.liberar(14)$$, '42501', null, 'El jugador no se libera solo');
reset role;
select pg_temp.como(13);
select throws_ok($$select pg_temp.liberar(14)$$, '42501', null, 'El capitán no libera');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.liberar(14, '  ')$$, 'P0001', 'El motivo es obligatorio',
  'Liberar exige un motivo');
select throws_ok($$select pg_temp.liberar(14, null)$$, 'P0001', 'El motivo es obligatorio',
  'Un motivo nulo tampoco');
select throws_ok($$select public.liberar_jugador(0, pg_temp.u(14), 'x')$$, 'P0001',
  'La inscripción no existe', 'La inscripción debe existir');
select throws_ok($$select pg_temp.liberar(21)$$, 'P0001', 'El jugador no está en la inscripción',
  'El jugador debe estar inscrito');
select lives_ok($$select pg_temp.liberar(14)$$, 'El admin libera a un jugador');
select throws_ok($$select pg_temp.liberar(14)$$, 'P0001', 'El jugador no está en la inscripción',
  'No se libera dos veces');
reset role;

select results_eq($$
  select jugador_id from public.inscripciones_jugadores
  where inscripcion_id = pg_temp.inscripcion('copa', 'a') and retirado_en is not null
$$, $$values (pg_temp.u(14))$$, 'Solo ese jugador queda retirado');
select results_eq($$
  select actor_id, accion, motivo, antes ->> 'jugador_id' from privado.auditoria
  where tabla = 'inscripciones' and registro_id = pg_temp.inscripcion('copa', 'a')::text
$$, $$values (pg_temp.u(2), 'liberar_jugador'::text, 'No quería'::text, pg_temp.u(14)::text)$$,
  'Liberar queda auditado una vez');
select pg_temp.como(14);
select lives_ok($$select public.desvincular_cuenta_riot((select c.id from public.cuentas_riot c where c.perfil_id = (select auth.uid())))$$, 'Ya liberado, desvincula su cuenta');
select is((select count(*) from public.inscripciones_jugadores
  where jugador_id = pg_temp.u(14) and torneo_id = pg_temp.torneo('copa')), 1::bigint,
  'El jugador liberado sigue viendo su fila');
reset role;

-- ---------------------------------------------------------------------------
-- Editar un torneo con inscripciones [S19]
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select lives_ok($$select pg_temp.editar('liga', '{"nombre": "Liga nueva", "tipo_horario": "flexible"}')$$,
  'Lo demás se sigue editando');
select lives_ok($$select pg_temp.editar('liga', '{"cupo_equipos": 8, "minimo_equipos": 5}')$$,
  'El cupo puede subir');
select throws_ok($$select pg_temp.editar('liga', '{"formato": "grupos"}')$$, 'P0001',
  'Con equipos inscritos no cambian la cuota, la bolsa, el formato, los grupos ni los rangos', 'El formato no');
select throws_ok($$select pg_temp.editar('liga', '{"rango_min_id": 1}')$$, 'P0001', null,
  'El rango mínimo no');
select throws_ok($$select pg_temp.editar('liga', '{"rango_max_id": 31}')$$, 'P0001', null,
  'El rango máximo no');
select throws_ok($$select pg_temp.editar('liga', '{"bolsa_fija_centavos": 100001}')$$, 'P0001',
  'Con equipos inscritos no cambian la cuota, la bolsa, el formato, los grupos ni los rangos', 'La bolsa no');
select throws_ok($$select pg_temp.editar('liga', '{"cuota_centavos": 1}')$$, 'P0001',
  'Con equipos inscritos no cambian la cuota, la bolsa, el formato, los grupos ni los rangos', 'La cuota no');
select throws_ok($$select pg_temp.editar('liga', '{"tipo_bolsa": "variable", "cuota_centavos": 1,
  "bolsa_fija_centavos": null, "bolsa_variable_pb": 7000}')$$, 'P0001',
  'Con equipos inscritos no cambian la cuota, la bolsa, el formato, los grupos ni los rangos',
  'El tipo de bolsa no');
select lives_ok($$select pg_temp.editar('pronto', '{"formato": "grupos",
  "equipos_por_grupo": 4, "clasifican_por_grupo": 2, "rango_min_id": 1,
  "bolsa_fija_centavos": 0}')$$, 'Sin inscripciones se edita todo');
reset role;

-- Quinto equipo: a se inscribe sin 14, con 12 y 15 de titulares y otro en su lugar.
update public.jugadores_equipos set salida_en = clock_timestamp(), salida_por = pg_temp.u(13)
where perfil_id = pg_temp.u(14);
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, creado_por)
values (pg_temp.equipo('a'), pg_temp.u(22), 'titular', 'adc', pg_temp.u(13));
select pg_temp.como(13);
select lives_ok($$select pg_temp.inscribir('liga', 'a')$$, 'Con más cupo entra el quinto');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.editar('liga', '{"cupo_equipos": 4, "minimo_equipos": 4}')$$,
  'P0001', 'El cupo no puede ser menor que los equipos inscritos (5)',
  'El cupo no baja de los inscritos');
select lives_ok($$select pg_temp.editar('liga', '{"cupo_equipos": 5, "minimo_equipos": 4}')$$,
  'El cupo baja hasta los inscritos');
reset role;

-- ---------------------------------------------------------------------------
-- Cancelar una inscripción: solo un admin, con motivo
-- ---------------------------------------------------------------------------

create function pg_temp.cancelar(p_motivo text default ' Error ') returns void language sql as
$$ select public.cancelar_inscripcion(pg_temp.inscripcion('liga', 'e'), p_motivo) $$;

select pg_temp.como();
select throws_ok($$select pg_temp.cancelar()$$, '42501', null, 'Anónimo no cancela');
reset role;
select pg_temp.como(51);
select throws_ok($$select pg_temp.cancelar()$$, '42501', null,
  'El capitán no da de baja a su equipo');
reset role;
select pg_temp.como(2);
select throws_ok($$select pg_temp.cancelar('')$$, 'P0001', 'El motivo es obligatorio',
  'Cancelar exige un motivo');
select throws_ok($$select public.cancelar_inscripcion(0, 'x')$$, 'P0001',
  'La inscripción no existe', 'La inscripción debe existir');
select lives_ok($$select pg_temp.cancelar()$$, 'El admin cancela la inscripción');
select throws_ok($$select pg_temp.cancelar()$$, 'P0001', 'La inscripción ya está cancelada',
  'No se cancela dos veces');
select throws_ok(format('select public.liberar_jugador(%s, %L, %L)',
  pg_temp.inscripcion('liga', 'e'), pg_temp.u(52), 'x'), 'P0001',
  'La inscripción ya está cancelada', 'De una cancelada no se libera');
reset role;

select results_eq($$
  select estado, cancelada_en = now(),
    (select bool_and(j.retirado_en = now()) from public.inscripciones_jugadores j
     where j.inscripcion_id = i.id)
  from public.inscripciones i where i.id = pg_temp.inscripcion('liga', 'e')
$$, $$values ('cancelada'::text, true, true)$$, 'Queda cancelada y sus jugadores, libres');
select results_eq($$
  select actor_id, accion, motivo, antes ->> 'estado', despues ->> 'estado'
  from privado.auditoria
  where tabla = 'inscripciones' and registro_id = pg_temp.inscripcion('liga', 'e')::text
$$, $$values (pg_temp.u(2), 'cancelar_inscripcion'::text, 'Error'::text, 'confirmada'::text,
  'cancelada'::text)$$, 'Cancelar queda auditado');
select is((select count(*) from public.inscripciones
  where torneo_id = pg_temp.torneo('liga') and estado = 'confirmada'), 4::bigint,
  'Las demás no cambian');

-- Quién ve una cancelada.
create function pg_temp.ve_cancelada() returns text language sql stable as $$
  select (select count(*) from public.inscripciones where id = pg_temp.inscripcion('liga', 'e'))
    || ' ' || (select count(*) from public.inscripciones_jugadores
      where inscripcion_id = pg_temp.inscripcion('liga', 'e')) $$;
select pg_temp.como();
select is(pg_temp.ve_cancelada(), '0 0', 'Anónimo no ve una cancelada');
reset role;
select pg_temp.como(41);
select is(pg_temp.ve_cancelada(), '0 0', 'El capitán de otro equipo tampoco');
reset role;
select pg_temp.como(51);
select is(pg_temp.ve_cancelada(), '1 5', 'El capitán del equipo sí');
select lives_ok($$select public.transferir_propiedad(pg_temp.equipo('e'), pg_temp.u(4))$$,
  'La propiedad pasa a alguien del staff');
reset role;
select pg_temp.como(4);
select is(pg_temp.ve_cancelada(), '1 5', 'El capitán la ve aunque no juegue');
select lives_ok($$select public.transferir_propiedad(pg_temp.equipo('e'), pg_temp.u(51))$$,
  'La propiedad vuelve');
reset role;
select pg_temp.como(52);
select is(pg_temp.ve_cancelada(), '1 5', 'Un jugador incluido sí');
reset role;
select pg_temp.como(2);
select is(pg_temp.ve_cancelada(), '1 5', 'Un admin sí');
reset role;

select pg_temp.como(51);
select lives_ok($$select pg_temp.inscribir('liga', 'e')$$,
  'Al cancelar se libera el lugar y el equipo puede volver');
reset role;
select is((select count(*) from public.inscripciones
  where torneo_id = pg_temp.torneo('liga') and equipo_id = pg_temp.equipo('e')), 2::bigint,
  'La anterior queda en el historial');

-- ---------------------------------------------------------------------------
-- Cancelar el torneo cancela sus inscripciones
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select lives_ok($$select public.cancelar_torneo(pg_temp.torneo('liga'), 'Sin sede')$$,
  'Se cancela el torneo');
reset role;
select is_empty($$
  select 1 from public.inscripciones
  where torneo_id = pg_temp.torneo('liga') and (estado <> 'cancelada' or cancelada_en is null)
$$, 'Todas quedan canceladas');
select is_empty($$
  select 1 from public.inscripciones_jugadores
  where torneo_id = pg_temp.torneo('liga') and retirado_en is null
$$, 'Todos sus jugadores quedan libres');
select isnt_empty($$
  select 1 from public.inscripciones_jugadores
  where torneo_id = pg_temp.torneo('copa') and retirado_en is null
$$, 'Los de otro torneo no cambian');
select pg_temp.como(51);
select lives_ok($$select public.disolver_equipo(pg_temp.equipo('e'))$$,
  'Cancelado el torneo, el equipo se puede disolver');
reset role;
select pg_temp.como(41);
select lives_ok($$select public.desvincular_cuenta_riot((select c.id from public.cuentas_riot c where c.perfil_id = (select auth.uid())))$$,
  'Y el jugador puede desvincular su cuenta');
reset role;
select pg_temp.como(2);
select throws_ok(format('select public.cancelar_inscripcion(%s, %L)',
  pg_temp.inscripcion('liga', 'c'), 'x'), 'P0001', 'El torneo ya terminó o está cancelado',
  'En un torneo cancelado ya no se cancela la inscripción');
reset role;

-- Terminado el torneo, la inscripción ya no ata al equipo ni a la cuenta y
-- sigue siendo historial.
update public.torneos set estado = 'finalizado'
where id = pg_temp.torneo('copa');
select pg_temp.como(2);
select throws_ok($$select pg_temp.liberar(15)$$, 'P0001', 'El torneo ya terminó o está cancelado',
  'En uno terminado no se libera');
reset role;
select pg_temp.como(15);
select lives_ok($$select public.desvincular_cuenta_riot((select c.id from public.cuentas_riot c where c.perfil_id = (select auth.uid())))$$, 'Terminado el torneo, se desvincula');
reset role;
select pg_temp.como(13);
select lives_ok($$select public.disolver_equipo(pg_temp.equipo('a'))$$,
  'Terminado el torneo, el equipo se disuelve');
reset role;
select pg_temp.como();
select is(pg_temp.visibles(pg_temp.torneo('copa')), '1 6', 'La inscripción sigue en el historial');
reset role;

select * from finish();
rollback;
