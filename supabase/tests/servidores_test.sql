begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipo 1 (propietario 11) y equipo 2 (propietario 21). El 12
-- está en el equipo 1 y tendrá cuentas de LAN y NA; el 13, solo de NA.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0018-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-serv-' || n $$;

create function pg_temp.vincular(n int, p_puuid text, p_servidor text) returns bigint
language sql as $$
  select public.vincular_cuenta_riot(pg_temp.u(n), p_puuid, 'Nombre', p_servidor, p_servidor, 'rso') $$;

create function pg_temp.cuentas(n int) returns text language sql stable as $$
  select string_agg(region, ' ' order by region) from public.cuentas_riot
  where perfil_id = pg_temp.u(n) $$;

create function pg_temp.cuenta(p_puuid text) returns bigint language sql stable security definer as
$$ select id from public.cuentas_riot where puuid = p_puuid $$;

create function pg_temp.servidores(n int) returns text language sql stable as $$
  select string_agg(servidor, ' ' order by servidor) from public.equipos_servidores
  where equipo_id = pg_temp.equipo(n) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'serv' || n || '@prueba.test' from unnest(array[2, 11, 12, 13, 21]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_serv' || n from unnest(array[2, 11, 12, 13, 21]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');

select pg_temp.como(11);
select public.crear_equipo('Prueba serv 1', 'prueba-serv-1', 'titular', 'mid');
reset role;
select pg_temp.como(21);
select public.crear_equipo('Prueba serv 2', 'prueba-serv-2', 'titular', 'mid');
reset role;
insert into public.jugadores_equipos (equipo_id, perfil_id, tipo, rol_juego, creado_por)
select pg_temp.equipo(1), pg_temp.u(n), 'titular', 'top', pg_temp.u(11) from unnest(array[12, 13]) n;

-- ---------------------------------------------------------------------------
-- La lista de servidores
-- ---------------------------------------------------------------------------

select pg_temp.como();
select ok((select count(*) from public.servidores) >= 15, 'Anónimo lee los servidores');
select is((select nombre from public.servidores where codigo = 'RU'), 'Rusia', 'Rusia está');
reset role;

-- ---------------------------------------------------------------------------
-- Una cuenta de Riot por servidor
-- ---------------------------------------------------------------------------

select lives_ok($$select pg_temp.vincular(12, 'serv-lan-12', 'LAN')$$, 'Vincula una de LAN');
select lives_ok($$select pg_temp.vincular(12, 'serv-na-12', 'NA')$$, 'Y otra de NA');
select is(pg_temp.cuentas(12), 'LAN NA', 'Tiene las dos');
select throws_ok($$select pg_temp.vincular(12, 'serv-lan-12b', 'LAN')$$, '23505', null,
  'Dos del mismo servidor no');
select throws_ok($$select pg_temp.vincular(11, 'serv-xx-11', 'XX')$$, '23503', null,
  'Un servidor que no existe falla');
select lives_ok($$select pg_temp.vincular(13, 'serv-na-13', 'NA')$$, 'El 13 solo tiene NA');

select privado.registrar_intento_riot(pg_temp.u(12));
select throws_ok($$select public.iniciar_verificacion_riot(
  pg_temp.u(12), 'serv-lan-12c', 'Otra', 'LAN', 'LAN', 5000)$$, 'P0001',
  'Ya tienes una cuenta vinculada en ese servidor; desvincúlala antes',
  'No se verifica otra del mismo servidor');
select lives_ok($$select public.iniciar_verificacion_riot(
  pg_temp.u(12), 'serv-euw-12', 'Otra', 'EUW', 'EUW', 5000)$$,
  'Sí se verifica una de otro servidor');

select pg_temp.como(11);
select throws_ok(format('select public.desvincular_cuenta_riot(%s)',
  pg_temp.cuenta('serv-na-12')), 'P0001',
  'No tienes esa cuenta de Riot vinculada', 'Nadie desvincula la cuenta de otro');
reset role;
select pg_temp.como(12);
select lives_ok(format('select public.desvincular_cuenta_riot(%s)',
  pg_temp.cuenta('serv-na-12')), 'Desvincula la de NA');
reset role;
select lives_ok($$select pg_temp.vincular(12, 'serv-na-12', 'NA')$$, 'Y la vuelve a vincular');

-- ---------------------------------------------------------------------------
-- Equipos en varios servidores y scrims
-- ---------------------------------------------------------------------------

select is(pg_temp.servidores(1), 'LAN', 'Un equipo empieza en LAN');
select pg_temp.como(21);
select lives_ok(format('select public.actualizar_datos_equipo(%s, %L, %L, %L, %L)',
  pg_temp.equipo(2), '', 'competitivo', '{}', '{NA,EUW}'), 'Juega en NA y EUW');
select throws_ok(format('select public.actualizar_datos_equipo(%s, %L, %L, %L, %L)',
  pg_temp.equipo(2), '', 'competitivo', '{}', '{}'), 'P0001',
  'Elige al menos un servidor', 'Sin servidores no');
select throws_ok(format('select public.actualizar_datos_equipo(%s, %L, %L, %L, %L)',
  pg_temp.equipo(2), '', 'competitivo', '{}', '{XX}'), '23503', null,
  'A uno que no existe, no');
select lives_ok(format('select public.actualizar_datos_equipo(%s, %L, %L, %L)',
  pg_temp.equipo(2), '', 'competitivo', '{}'), 'Sin servidores, conserva los que tenía');
select is(pg_temp.servidores(2), 'EUW NA', 'Sigue en NA y EUW');
reset role;

create function pg_temp.scrim(n int, p_formato text) returns bigint language sql stable
security definer as $$
  select id from public.scrims where equipo_anfitrion_id = pg_temp.equipo(n) and formato = p_formato $$;

create function pg_temp.ofrecidos(p_scrim bigint) returns text language sql stable as $$
  select string_agg(servidor, ' ' order by servidor) from public.scrims_servidores
  where scrim_id = p_scrim $$;

select pg_temp.como(21);
select throws_ok(format('select public.publicar_scrim(%s, %L, %L, null, null, %L)',
  pg_temp.equipo(2), now() + interval '1 day', 'BO1', '{LAN}'), 'P0001',
  'Tu equipo no juega en ese servidor', 'Solo ofrece servidores donde juega');
select lives_ok(format('select public.publicar_scrim(%s, %L, %L)',
  pg_temp.equipo(2), now() + interval '1 day', 'BO1'), 'Sin elegir, ofrece todos los suyos');
select lives_ok(format('select public.publicar_scrim(%s, %L, %L, null, null, %L)',
  pg_temp.equipo(2), now() + interval '1 day', 'BO3', '{NA}'), 'O solo los que elige');
reset role;
select is(pg_temp.ofrecidos(pg_temp.scrim(2, 'BO1')), 'EUW NA', 'La primera busca en NA y EUW');
select is((select servidor from public.scrims where id = pg_temp.scrim(2, 'BO1')), null,
  'Y todavía no tiene servidor');
select is((select servidor from public.scrims where id = pg_temp.scrim(2, 'BO3')), 'NA',
  'Con uno solo, ya es de ese servidor');

-- El 1 solo juega en LAN y aun así pide scrims de NA: se ponen de acuerdo.
select pg_temp.como(11);
select throws_ok(format('select public.aceptar_scrim(%s, %s)', pg_temp.scrim(2, 'BO1'), pg_temp.equipo(1)),
  'P0001', 'Elige uno de los servidores de la scrim', 'Con varios, quien acepta elige');
select throws_ok(format('select public.aceptar_scrim(%s, %s, %L)', pg_temp.scrim(2, 'BO1'), pg_temp.equipo(1), 'KR'),
  'P0001', 'La scrim no se busca en ese servidor', 'Uno que no se ofrece, no');
select lives_ok(format('select public.aceptar_scrim(%s, %s, %L)', pg_temp.scrim(2, 'BO1'), pg_temp.equipo(1), 'NA'),
  'Un equipo de LAN acepta en NA');
select lives_ok(format('select public.aceptar_scrim(%s, %s)', pg_temp.scrim(2, 'BO3'), pg_temp.equipo(1)),
  'Y la de un solo servidor, sin elegir');
reset role;
select is((select servidor from public.scrims where id = pg_temp.scrim(2, 'BO1')), 'NA',
  'Queda en el servidor que eligió');

select pg_temp.como(21);
select public.responder_scrim(pg_temp.scrim(2, 'BO1'), false);
reset role;
select is((select estado || ' ' || coalesce(servidor, '-') from public.scrims where id = pg_temp.scrim(2, 'BO1')),
  'disponible -', 'Al rechazarla vuelve a buscarse en todos sus servidores');

-- ---------------------------------------------------------------------------
-- Torneos: solo LAN, con la cuenta de LAN de cada jugador
-- ---------------------------------------------------------------------------

select throws_ok($$insert into public.torneos (nombre, slug, formato, tipo_horario,
  inscripcion_abre_en, inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos,
  cuota_centavos, tipo_bolsa, bolsa_fija_centavos, region, creado_por)
  values ('NA', 'prueba-serv-na', 'eliminacion_directa', 'fijo', now(), now() + interval '1 day',
  now() + interval '2 days', 8, 4, 0, 'fija', 0, 'NA', pg_temp.u(2))$$, '23514', null,
  'Los torneos siguen solo en LAN');

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, estado, publicado_en, creado_por)
values ('Copa', 'prueba-serv-copa', 'eliminacion_directa', 'fijo', now(),
  now() + interval '1 day', now() + interval '2 days', 8, 4, 0, 'fija', 0,
  'publicado', now(), pg_temp.u(2));

create function pg_temp.candidato(n int) returns text language sql stable as $$
  select coalesce(problema, 'cumple') || ' ' || coalesce(c.region, '-')
  from privado.candidatos_inscripcion(
    (select id from public.torneos where slug = 'prueba-serv-copa'), pg_temp.equipo(1)) x
  left join public.cuentas_riot c on c.id = x.cuenta_riot_id
  where x.jugador_id = pg_temp.u(n) $$;

select is(pg_temp.candidato(12), 'cumple LAN', 'Con cuentas de LAN y NA entra con la de LAN');
select is(pg_temp.candidato(13), 'sin_cuenta -', 'Con solo NA no tiene cuenta para el torneo');

select * from finish();
rollback;
