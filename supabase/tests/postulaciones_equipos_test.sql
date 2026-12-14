begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipo 1: propietario 11, manager 12, miembro 7.
-- Jugadores 5 y 6 sin equipo.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0080-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo() returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-po-1' $$;

-- La última postulación del jugador n (como superusuario).
create function pg_temp.postulacion(n int) returns bigint language sql stable as
$$ select max(id) from public.postulaciones_equipos where perfil_id = pg_temp.u(n) $$;

create function pg_temp.estado(n int) returns text language sql stable as
$$ select estado from public.postulaciones_equipos where id = pg_temp.postulacion(n) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'po' || n || '@prueba.test' from unnest(array[5, 6, 7, 11, 12]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_po' || n from unnest(array[5, 6, 7, 11, 12]) n;
select pg_temp.como(11);
select public.crear_equipo('Prueba po 1', 'prueba-po-1', 'titular', 'mid');
reset role;
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
values
  (pg_temp.equipo(), pg_temp.u(12), 'staff', null, false, 'manager', pg_temp.u(11)),
  (pg_temp.equipo(), pg_temp.u(7), 'suplente', 'top', false, null, pg_temp.u(11));

-- ---------------------------------------------------------------------------
-- Postularse
-- ---------------------------------------------------------------------------

select pg_temp.como(5);
select throws_ok(format('select public.postularme_equipo(%s, %L)', pg_temp.equipo(), 'jungla'),
  'P0001', 'El equipo no tiene un anuncio publicado', 'Sin anuncio no hay postulación');
reset role;

select pg_temp.como(11);
select public.publicar_anuncio_equipo(pg_temp.equipo(), '{jungla,coach,staff}', '{LAN}',
  'Buscamos jungla, coach y staff');
reset role;

select pg_temp.como();
select throws_ok(format('select public.postularme_equipo(%s, %L)', pg_temp.equipo(), 'jungla'),
  '42501', null, 'Anónimo no se postula');
reset role;

select pg_temp.como(5);
select throws_ok(format('select public.postularme_equipo(%s, %L)', pg_temp.equipo(), 'mid'),
  'P0001', 'El equipo no busca ese rol', 'Solo a un rol que busca el anuncio');
select lives_ok(
  format('select public.postularme_equipo(%s, %L, %L)', pg_temp.equipo(), 'jungla', '  Main jungla, diamante  '),
  'Un jugador sin equipo se postula a un rol del anuncio');
select throws_ok(format('select public.postularme_equipo(%s, %L)', pg_temp.equipo(), 'coach'),
  'P0001', 'Ya tienes una postulación pendiente con este equipo', 'Una pendiente por equipo');
reset role;

-- Su id, para usarlo con usuarios que no la ven.
select pg_temp.postulacion(5) as p5 \gset

select is((select rol || ' ' || estado || ' ' || nota from public.postulaciones_equipos
  where id = pg_temp.postulacion(5)), 'jungla pendiente Main jungla, diamante',
  'Se guarda pendiente, con la nota recortada');
select is((select array_agg(perfil_id order by perfil_id) from public.notificaciones
  where tipo = 'fichaje_postulacion' and postulacion_equipo_id = pg_temp.postulacion(5)),
  array[pg_temp.u(11), pg_temp.u(12)], 'Les avisa al propietario y a los managers');

select pg_temp.como(7);
select throws_ok(format('select public.postularme_equipo(%s, %L)', pg_temp.equipo(), 'jungla'),
  'P0001', 'Ya estás en este equipo', 'Un miembro no se postula a su equipo');
reset role;

-- ---------------------------------------------------------------------------
-- Quién la ve
-- ---------------------------------------------------------------------------

select pg_temp.como(5);
select is((select count(*)::int from public.postulaciones_equipos), 1, 'El jugador ve la suya');
reset role;
select pg_temp.como(12);
select is((select count(*)::int from public.postulaciones_equipos where equipo_id = pg_temp.equipo()),
  1, 'Un manager ve las de su equipo');
reset role;
select pg_temp.como(6);
select is((select count(*)::int from public.postulaciones_equipos), 0, 'Otro jugador no la ve');
reset role;
select pg_temp.como(7);
select is((select count(*)::int from public.postulaciones_equipos), 0,
  'Un miembro sin cargo no la ve');
reset role;
select pg_temp.como();
select throws_ok('select count(*) from public.postulaciones_equipos', '42501', null,
  'Anónimo no lee postulaciones');
reset role;

select pg_temp.como(5);
select throws_ok(format('update public.postulaciones_equipos set estado = %L', 'aceptada'),
  '42501', null, 'Nadie la cambia directo');
reset role;

-- ---------------------------------------------------------------------------
-- Responder
-- ---------------------------------------------------------------------------

select pg_temp.como(7);
select throws_ok(format('select public.responder_postulacion_equipo(%s, true, %L, %L)',
    :p5, 'titular', 'jungla'),
  '42501', null, 'Un miembro sin cargo no responde');
reset role;
select pg_temp.como(5);
select throws_ok(format('select public.responder_postulacion_equipo(%s, true, %L, %L)',
    :p5, 'titular', 'jungla'),
  '42501', null, 'El jugador no acepta su propia postulación');
reset role;

select pg_temp.como(12);
select throws_ok(format('select public.responder_postulacion_equipo(%s, true)', :p5),
  'P0001', 'Elige el lugar del jugador en el equipo', 'Aceptar pide el lugar');
select lives_ok(format('select public.responder_postulacion_equipo(%s, true, %L, %L)',
    :p5, 'titular', 'jungla'),
  'Un manager la acepta');
select throws_ok(format('select public.responder_postulacion_equipo(%s, false)', :p5),
  'P0001', 'La postulación ya no está pendiente', 'No se responde dos veces');
reset role;

select is(pg_temp.estado(5), 'aceptada', 'Queda aceptada');
select is((select tipo || ' ' || rol_juego from public.jugadores_equipos
  where equipo_id = pg_temp.equipo() and perfil_id = pg_temp.u(5) and salida_en is null),
  'titular jungla', 'El jugador entra al equipo con el lugar que eligió el manager');
select is((select count(*)::int from public.notificaciones
  where perfil_id = pg_temp.u(5) and tipo = 'fichaje_aceptada'), 1, 'Al jugador le avisa');
select is((select count(*)::int from public.notificaciones
  where postulacion_equipo_id = pg_temp.postulacion(5) and tipo = 'fichaje_postulacion'
    and leida_en is null), 0, 'Los avisos a los managers quedan leídos');

-- Retirarse, volver y que la rechacen.
select pg_temp.como(6);
select lives_ok(format('select public.postularme_equipo(%s, %L)', pg_temp.equipo(), 'coach'),
  'Otro jugador se postula');
select throws_ok(format('select public.retirar_postulacion_equipo(%s)', :p5),
  'P0001', 'No tienes esa postulación pendiente', 'Solo retira las suyas');
select lives_ok(format('select public.retirar_postulacion_equipo(%s)', pg_temp.postulacion(6)),
  'La retira');
reset role;
select is(pg_temp.estado(6), 'retirada', 'Queda retirada');

select pg_temp.como(6);
select lives_ok(format('select public.postularme_equipo(%s, %L)', pg_temp.equipo(), 'coach'),
  'Vuelve a postularse');
reset role;
select is((select count(*)::int from public.notificaciones n
  join public.postulaciones_equipos p on p.id = n.postulacion_equipo_id
  where p.perfil_id = pg_temp.u(6) and n.tipo = 'fichaje_postulacion' and n.perfil_id = pg_temp.u(11)),
  1, 'Volver el mismo día no avisa otra vez');

select pg_temp.como(11);
select lives_ok(format('select public.responder_postulacion_equipo(%s, false)', pg_temp.postulacion(6)),
  'El propietario la rechaza');
reset role;
select is(pg_temp.estado(6), 'rechazada', 'Queda rechazada');
select is((select count(*)::int from public.notificaciones
  where perfil_id = pg_temp.u(6) and tipo = 'fichaje_rechazada'), 1, 'Al jugador le avisa');
select is_empty(format('select 1 from public.jugadores_equipos where equipo_id = %s and perfil_id = %L',
  pg_temp.equipo(), pg_temp.u(6)), 'Rechazado no entra');

-- Tras un rechazo, espera 7 días para volver a postularse a ese equipo.
select pg_temp.como(6);
select throws_ok(format('select public.postularme_equipo(%s, %L)', pg_temp.equipo(), 'staff'),
  'P0001', 'Este equipo rechazó tu postulación hace poco. Podrás postularte otra vez en unos días',
  'No se vuelve a postular justo después de un rechazo');
reset role;
update public.postulaciones_equipos set respondida_en = now() - interval '8 days'
where id = pg_temp.postulacion(6);

-- Responder una postulación que no existe da el mismo error que una ajena.
select pg_temp.como(6);
select throws_ok('select public.responder_postulacion_equipo(999999999, false)',
  '42501', null, 'No revela qué postulaciones existen');
reset role;

-- ---------------------------------------------------------------------------
-- Se cierra sola
-- ---------------------------------------------------------------------------

-- Si entra por una invitación, la postulación sobra.
select pg_temp.como(6);
select public.postularme_equipo(pg_temp.equipo(), 'staff');
reset role;
select pg_temp.como(11);
select public.invitar_jugador(pg_temp.equipo(), pg_temp.u(6), 'staff');
reset role;
select pg_temp.como(6);
select public.responder_invitacion(
  (select max(id) from public.invitaciones_equipos where perfil_id = pg_temp.u(6)), true);
reset role;
select is(pg_temp.estado(6), 'cerrada', 'Entrar por otra vía la cierra');

-- Retirar el anuncio cierra las pendientes; si vuelve a publicarlo y el
-- jugador se postula otra vez el mismo día, a los managers sí les avisa.
insert into auth.users (id, email) values (pg_temp.u(8), 'po8@prueba.test');
insert into public.perfiles (id, nombre_usuario) values (pg_temp.u(8), 'prueba_po8');
select pg_temp.como(8);
select public.postularme_equipo(pg_temp.equipo(), 'jungla');
reset role;
select pg_temp.como(11);
select public.retirar_anuncio_equipo(pg_temp.equipo());
reset role;
select is(pg_temp.estado(8), 'cerrada', 'Retirar el anuncio cierra las pendientes');
select pg_temp.como(11);
select public.publicar_anuncio_equipo(pg_temp.equipo(), '{jungla}', '{LAN}', 'Otra vez');
reset role;
select pg_temp.como(8);
select public.postularme_equipo(pg_temp.equipo(), 'jungla');
reset role;
select is((select count(*)::int from public.notificaciones
  where postulacion_equipo_id = pg_temp.postulacion(8) and perfil_id = pg_temp.u(11)
    and leida_en is null), 1, 'Tras un cierre, la nueva postulación sí avisa');

select * from finish();
rollback;
