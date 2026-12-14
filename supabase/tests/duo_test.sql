begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. El 1 publica; el 2 y el 3 se postulan. El 1 tiene cuenta en
-- LAN y en NA; el 2, en LAN.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0025-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.cuenta(n int, p_servidor text) returns bigint language sql stable as
$$ select id from public.cuentas_riot where perfil_id = pg_temp.u(n) and region = p_servidor $$;

create function pg_temp.anuncio() returns bigint language sql stable as
$$ select id from public.anuncios_duo where perfil_id = pg_temp.u(1) and retirado_en is null
   and cuenta_riot_id = pg_temp.cuenta(1, 'LAN') $$;

create function pg_temp.postulacion(n int) returns bigint language sql stable as
$$ select id from public.postulaciones_duo where perfil_id = pg_temp.u(n) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'duo' || n || '@prueba.test' from generate_series(1, 4) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_duo' || n from generate_series(1, 4) n;
insert into public.cuentas_riot (perfil_id, puuid, nombre_juego, etiqueta, region, rango_id,
  rango_actualizado_en, verificada_en, metodo_verificacion, creado_por)
values
  (pg_temp.u(1), 'prueba-duo-1', 'Duo1', 'LAN', 'LAN', 13, now(), now(), 'rso', pg_temp.u(1)),
  (pg_temp.u(1), 'prueba-duo-1na', 'Duo1', 'NA1', 'NA', 10, now(), now(), 'rso', pg_temp.u(1)),
  (pg_temp.u(2), 'prueba-duo-2', 'Duo2', 'LAN', 'LAN', 12, now(), now(), 'rso', pg_temp.u(2));

-- ---------------------------------------------------------------------------
-- Publicar
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok(format('select public.publicar_anuncio_duo(%s, %L, %L, true, null)',
  pg_temp.cuenta(1, 'LAN'), 'adc', '{support}'), 'P0001', 'Esa cuenta de Riot no es tuya',
  'No se publica con una cuenta ajena');
reset role;

select pg_temp.como(1);
select lives_ok(format('select public.publicar_anuncio_duo(%s, %L, %L, true, %L)',
  pg_temp.cuenta(1, 'LAN'), 'adc', '{support,jungla}', 'Juego de noche'), 'Publica en LAN');
select lives_ok(format('select public.publicar_anuncio_duo(%s, %L, %L, false, null)',
  pg_temp.cuenta(1, 'LAN'), 'adc', '{support}'), 'Volver a publicar lo reemplaza');
select lives_ok(format('select public.publicar_anuncio_duo(%s, %L, %L, true, null)',
  pg_temp.cuenta(1, 'NA'), 'mid', '{jungla}'), 'Y aparte en NA');
select throws_ok(format('select public.publicar_anuncio_duo(%s, %L, %L, true, null)',
  pg_temp.cuenta(1, 'LAN'), 'adc', '{}'), '23514', null, 'Al menos un rol buscado');
select throws_ok(format('select public.publicar_anuncio_duo(%s, %L, %L, true, null)',
  pg_temp.cuenta(1, 'LAN'), 'coach', '{support}'), '23514', null, 'Solo roles de juego');
reset role;
select is((select count(*)::int from public.anuncios_duo where perfil_id = pg_temp.u(1)),
  2, 'Un anuncio por cuenta');
select is((select microfono from public.anuncios_duo where id = pg_temp.anuncio()),
  false, 'Con los datos nuevos');

select pg_temp.como();
select is((select count(*)::int from public.anuncios_duo where perfil_id = pg_temp.u(1)),
  2, 'Anónimo ve los anuncios');
reset role;

-- ---------------------------------------------------------------------------
-- Postularse
-- ---------------------------------------------------------------------------

select pg_temp.como(1);
select throws_ok(format('select public.postular_duo(%s, null)', pg_temp.anuncio()), 'P0001',
  'No puedes postularte a tu anuncio', 'No a su propio anuncio');
reset role;

select pg_temp.como(2);
select lives_ok(format('select public.postular_duo(%s, %L)', pg_temp.anuncio(), 'Hola'),
  'El 2 se postula');
select lives_ok(format('select public.postular_duo(%s, %L)', pg_temp.anuncio(), 'Hola, soy support'),
  'Y edita su nota');
reset role;
select is((select nota from public.postulaciones_duo where id = pg_temp.postulacion(2)),
  'Hola, soy support', 'Una sola postulación, con la nota nueva');
select is((select count(*)::int from public.notificaciones
  where perfil_id = pg_temp.u(1) and tipo = 'duo_postulacion'),
  1, 'Avisa una vez a quien publicó');
-- El id de la postulación del 2, leído sin RLS: el 3 no la ve.
select set_config('duo.p2', pg_temp.postulacion(2)::text, true);

select pg_temp.como(3);
select lives_ok(format('select public.postular_duo(%s, null)', pg_temp.anuncio()),
  'El 3 se postula');
select is((select count(*)::int from public.postulaciones_duo), 1, 'Solo ve la suya');
select is_empty(format('select * from public.contacto_duo(%s)', current_setting('duo.p2')),
  'No ve el contacto de otros');
-- Retirarse y volver a postularse el mismo día no vuelve a avisar.
select lives_ok(format('select public.retirar_postulacion_duo(%s)', pg_temp.postulacion(3)),
  'El 3 retira su postulación');
select lives_ok(format('select public.postular_duo(%s, null)', pg_temp.anuncio()),
  'Y se vuelve a postular');
reset role;
select is((select count(*)::int from public.notificaciones
  where perfil_id = pg_temp.u(1) and postulacion_duo_id = pg_temp.postulacion(3)),
  1, 'El mismo día se avisa una sola vez por postulación');

-- Si el aviso fue otro día, sí avisa.
update public.notificaciones set creado_en = now() - interval '1 day'
where postulacion_duo_id = pg_temp.postulacion(3);
select pg_temp.como(3);
select lives_ok(format('select public.retirar_postulacion_duo(%s)', pg_temp.postulacion(3)),
  'El 3 se retira otra vez');
select lives_ok(format('select public.postular_duo(%s, null)', pg_temp.anuncio()),
  'Y vuelve al día siguiente');
reset role;
select is((select count(*)::int from public.notificaciones
  where perfil_id = pg_temp.u(1) and postulacion_duo_id = pg_temp.postulacion(3)),
  2, 'Otro día sí vuelve a avisar');

-- ---------------------------------------------------------------------------
-- Responder
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok(format('select public.responder_postulacion_duo(%s, true)', pg_temp.postulacion(2)),
  'P0001', 'Solo quien publicó responde', 'El postulante no se acepta solo');
select is_empty(format('select * from public.contacto_duo(%s)', pg_temp.postulacion(2)),
  'Sin aceptar no hay contacto');
reset role;

select pg_temp.como(1);
select is((select count(*)::int from public.postulaciones_duo), 2, 'Quien publicó ve las dos');
select lives_ok(format('select public.responder_postulacion_duo(%s, true)', pg_temp.postulacion(2)),
  'Acepta al 2');
select lives_ok(format('select public.responder_postulacion_duo(%s, false)', pg_temp.postulacion(3)),
  'Rechaza al 3');
select throws_ok(format('select public.responder_postulacion_duo(%s, false)', pg_temp.postulacion(2)),
  'P0001', 'La postulación ya no está pendiente', 'No se responde dos veces');
select is((select nombre_usuario from public.contacto_duo(pg_temp.postulacion(2))),
  'prueba_duo2', 'Ve el contacto del 2');
reset role;

select pg_temp.como(2);
select is((select nombre_usuario || ' ' || riot_id from public.contacto_duo(pg_temp.postulacion(2))),
  'prueba_duo1 Duo1#LAN', 'El 2 ve el contacto del 1, con su Riot ID');
select throws_ok(format('select public.postular_duo(%s, %L)', pg_temp.anuncio(), 'Otra'),
  'P0001', 'La postulación ya no está pendiente', 'Ya no edita una respondida');
reset role;
select is((select string_agg(tipo, ',' order by tipo) from public.notificaciones
  where perfil_id in (pg_temp.u(2), pg_temp.u(3))),
  'duo_aceptada,duo_rechazada', 'Les avisa la respuesta');

-- ---------------------------------------------------------------------------
-- Retirar, desvincular y anonimizar
-- ---------------------------------------------------------------------------

select pg_temp.como(4);
select throws_ok(format('select public.retirar_anuncio_duo(%s)', pg_temp.anuncio()), 'P0001',
  'No tienes ese anuncio', 'Nadie más lo retira');
reset role;

-- Al desvincular la cuenta de NA, su anuncio se retira.
select pg_temp.como(1);
select lives_ok(format('select public.desvincular_cuenta_riot(%s)', pg_temp.cuenta(1, 'NA')),
  'Desvincula NA');
reset role;
select is((select count(*)::int from public.anuncios_duo
  where perfil_id = pg_temp.u(1) and retirado_en is null), 1, 'Queda solo el de LAN');

select pg_temp.como(1);
select lives_ok(format('select public.retirar_anuncio_duo(%s)', pg_temp.anuncio()), 'Retira LAN');
reset role;
select is((select count(*)::int from public.anuncios_duo
  where perfil_id = pg_temp.u(1) and retirado_en is null), 0, 'Sin anuncios activos');

-- Al anonimizar, sus notas se borran y sus anuncios se retiran.
select pg_temp.como(1);
select lives_ok(format('select public.publicar_anuncio_duo(%s, %L, %L, true, %L)',
  pg_temp.cuenta(1, 'LAN'), 'adc', '{support}', 'Otra vez'), 'Publica de nuevo');
reset role;
set local role service_role;
select lives_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(1)), 'Anonimiza al 1');
select lives_ok(format('select public.anonimizar_perfil(%L)', pg_temp.u(2)), 'Anonimiza al 2');
reset role;
select is_empty(format($$select 1 from public.anuncios_duo
  where perfil_id = %L and (retirado_en is null or nota is not null)$$, pg_temp.u(1)),
  'Sus anuncios quedan retirados y sin nota');
select is_empty(format('select 1 from public.postulaciones_duo where perfil_id = %L and nota is not null',
  pg_temp.u(2)), 'Las notas de sus postulaciones se borran');

select is_empty($$
  select r.r, p.p from (values ('anon'), ('authenticated')) r (r)
  cross join (values ('insert'), ('update'), ('delete')) p (p)
  where has_table_privilege(r.r, 'public.anuncios_duo', p.p)
     or has_table_privilege(r.r, 'public.postulaciones_duo', p.p)
$$, 'Nadie escribe directo en las tablas');

select * from finish();
rollback;
