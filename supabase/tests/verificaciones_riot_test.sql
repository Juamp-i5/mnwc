begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Usuarios 1..8.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0001-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- Pide la cuenta <puuid> para el usuario n, que hoy usa el ícono indicado.
create function pg_temp.iniciar(n int, p_puuid text, p_icono int default 5000)
returns void language sql as $$
  select public.iniciar_verificacion_riot(
    pg_temp.u(n), p_puuid, 'Nombre', 'LAN', 'LAN', p_icono) $$;

create function pg_temp.intentar(n int) returns void language sql as
$$ select public.registrar_intento_riot(pg_temp.u(n)) $$;

create function pg_temp.comprobar(n int) returns setof text language sql as
$$ select puuid from public.registrar_comprobacion_riot(pg_temp.u(n)) $$;

create function pg_temp.vincular(n int, p_puuid text) returns bigint language sql as $$
  select public.vincular_cuenta_riot(
    pg_temp.u(n), p_puuid, 'Nombre', 'LAN', 'LAN', 'icono') $$;

-- Como si hubiera pasado ese tiempo; now() no avanza en la transacción.
create function pg_temp.pasan(n int, p_tiempo interval) returns void language sql as $$
  update privado.verificaciones_riot
  set ultimo_intento_en = ultimo_intento_en - p_tiempo,
      siguiente_en = siguiente_en - p_tiempo,
      vence_en = vence_en - p_tiempo
  where perfil_id = pg_temp.u(n) $$;

create function pg_temp.ultimo(n int) returns timestamptz language sql as $$
  select ultimo_intento_en from privado.verificaciones_riot where perfil_id = pg_temp.u(n) $$;

-- Lo que la página muestra: comprobaciones, segundos de espera y si ya falló.
create function pg_temp.estado(n int) returns text language sql as $$
  select concat_ws(' ', comprobaciones, espera_s, fallida)
  from public.leer_verificacion_riot(pg_temp.u(n)) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'riot' || n || '@prueba.test' from generate_series(1, 8) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_riot' || n from generate_series(1, 8) n;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

select ok((select relrowsecurity from pg_class
  where oid = 'privado.verificaciones_riot'::regclass), 'La tabla tiene RLS');

select is_empty($$
  select r.r, p.p
  from (values ('anon'), ('authenticated'), ('service_role')) r (r)
  cross join (values ('select'), ('insert'), ('update'), ('delete'), ('truncate')) p (p)
  where has_table_privilege(r.r, 'privado.verificaciones_riot', p.p)
$$, 'Nadie toca la tabla directo');

select is_empty($$
  select r.r, n.nspname, p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  cross join (values ('anon'), ('authenticated')) r (r)
  where n.nspname in ('public', 'privado')
    and p.proname in ('registrar_intento_riot', 'iniciar_verificacion_riot',
      'registrar_comprobacion_riot', 'leer_verificacion_riot',
      'limpiar_verificacion_riot', 'exigir_perfil_activo', 'vincular_cuenta_riot',
      'soltar_cuenta_riot')
    and has_function_privilege(r.r, p.oid, 'execute')
$$, 'Un usuario no ejecuta las funciones del servidor');

select is((
  select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('registrar_intento_riot', 'iniciar_verificacion_riot',
      'registrar_comprobacion_riot', 'leer_verificacion_riot')
    and has_function_privilege('service_role', p.oid, 'execute') and not p.prosecdef
), 4, 'El servidor ejecuta las cuatro, sin SECURITY DEFINER en public');

select pg_temp.como(1);
select throws_ok($$select public.leer_verificacion_riot('00000000-0000-0000-0001-000000000002')$$,
  '42501', null, 'Un usuario no lee la verificación de otro');
select throws_ok($$select public.registrar_comprobacion_riot('00000000-0000-0000-0001-000000000002')$$,
  '42501', null, 'Un usuario no gasta las comprobaciones de otro');
reset role;

-- ---------------------------------------------------------------------------
-- Espera entre búsquedas
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok('select pg_temp.intentar(2)', 'La primera búsqueda pasa');
select throws_ok('select pg_temp.intentar(2)', 'P0001',
  'Espera 30 s antes de intentar otra vez', 'La segunda, enseguida, no');
select lives_ok('select pg_temp.intentar(3)', 'La espera es por perfil');
reset role;

select pg_temp.pasan(2, interval '29.5 seconds');
set local role service_role;
select throws_ok('select pg_temp.intentar(2)', 'P0001',
  'Espera 1 s antes de intentar otra vez', 'Dice cuánto falta');
reset role;
select is(pg_temp.ultimo(2), now() - interval '29.5 seconds',
  'Un intento rechazado no alarga la espera');

select pg_temp.pasan(2, interval '0.5 seconds');
set local role service_role;
select lives_ok('select pg_temp.intentar(2)', 'A los 30 segundos pasa');
select throws_ok('select pg_temp.intentar(2)', 'P0001', null, 'Y la espera empieza de nuevo');
reset role;

-- ---------------------------------------------------------------------------
-- Iniciar
-- ---------------------------------------------------------------------------

set local role service_role;
select is_empty('select * from public.leer_verificacion_riot(pg_temp.u(1))',
  'Sin iniciar no hay nada que leer');
select throws_ok($$select pg_temp.iniciar(1, 'r-1')$$, 'P0001', null,
  'No se inicia sin registrar antes el intento');
select lives_ok('select pg_temp.intentar(1)', 'Registra el intento');
select is_empty('select * from public.leer_verificacion_riot(pg_temp.u(1))',
  'Un intento todavía no es una verificación');
select is_empty('select pg_temp.comprobar(1)', 'Ni se puede comprobar');
select lives_ok($$select pg_temp.iniciar(1, 'r-1')$$, 'El servidor inicia');
select results_eq(
  'select nombre_juego, etiqueta from public.leer_verificacion_riot(pg_temp.u(1))',
  $$values ('Nombre', 'LAN')$$, 'Guarda la cuenta pedida');
select ok((select icono_id between 0 and 28 from public.leer_verificacion_riot(pg_temp.u(1))),
  'Pide un ícono que todas las cuentas tienen');
select is(pg_temp.estado(1), '0 360 f', 'Comprobará en 6 minutos');
select is_empty('select * from public.leer_verificacion_riot(pg_temp.u(2))',
  'La verificación es de un solo perfil');
select throws_ok($$select pg_temp.iniciar(1, 'r-1', null)$$, 'P0001', null,
  'No se inicia sin saber el ícono actual');
select throws_ok($$select public.iniciar_verificacion_riot(
    pg_temp.u(1), 'r-1', 'Nombre', 'XX1', 'XX', 5000)$$, '23503', null,
  'Solo servidores que existen');
reset role;

-- El ícono es al azar: se repite lo suficiente para notar si saliera el actual.
create temp table iconos (icono_id smallint);
grant all on iconos to service_role;
set local role service_role;
do $$
begin
  for i in 1..400 loop
    perform pg_temp.iniciar(1, 'r-1', 7);
    insert into iconos select v.icono_id from public.leer_verificacion_riot(pg_temp.u(1)) v;
  end loop;
end $$;
reset role;
select is_empty('select 1 from iconos where icono_id = 7', 'Nunca pide el ícono que ya usa');
select ok((select count(distinct icono_id) > 10 from iconos), 'El ícono cambia');

-- ---------------------------------------------------------------------------
-- Comprobar: a los 6 minutos y una vez más un minuto después
-- ---------------------------------------------------------------------------

set local role service_role;
select is_empty('select pg_temp.comprobar(1)', 'Recién pedida no se comprueba');
reset role;
select pg_temp.pasan(1, interval '5 minutes 59.5 seconds');
set local role service_role;
select is_empty('select pg_temp.comprobar(1)', 'Antes de 6 minutos tampoco');
select is(pg_temp.estado(1), '0 1 f', 'Adelantarse no gasta la comprobación');
reset role;

select pg_temp.pasan(1, interval '0.5 seconds');
set local role service_role;
select results_eq('select pg_temp.comprobar(1)', $$values ('r-1')$$, 'A los 6 minutos sí');
select is(pg_temp.estado(1), '1 60 f', 'El reintento será un minuto después');
select is_empty('select pg_temp.comprobar(1)', 'Otra pestaña no la repite');
reset role;

select pg_temp.pasan(1, interval '1 minute');
set local role service_role;
select results_eq('select pg_temp.comprobar(1)', $$values ('r-1')$$, 'Reintenta');
select is(pg_temp.estado(1), '2 0 f', 'Falta la respuesta de Riot al reintento');
select lives_ok($$select public.fallar_verificacion_riot(pg_temp.u(1), 'r-1')$$,
  'El servidor informa que no coincidió');
select is(pg_temp.estado(1), '2 0 t', 'Ya falló');
reset role;

select pg_temp.pasan(1, interval '1 minute');
set local role service_role;
select is_empty('select pg_temp.comprobar(1)', 'No hay una tercera');
select is(pg_temp.estado(1), '2 0 t', 'El fallo se sigue mostrando');
select lives_ok($$select pg_temp.iniciar(1, 'r-1')$$, 'Se puede pedir otra vez');
select is(pg_temp.estado(1), '0 360 f', 'Y empieza desde cero');
reset role;

-- Quien vuelve tarde, pero a tiempo, todavía alcanza la comprobación.
select pg_temp.pasan(1, interval '9 minutes 59 seconds');
set local role service_role;
select is(pg_temp.estado(1), '0 0 f', 'La espera nunca es negativa');
select results_eq('select pg_temp.comprobar(1)', $$values ('r-1')$$, 'Antes de 10 minutos vale');
reset role;

set local role service_role;
select lives_ok($$select pg_temp.iniciar(1, 'r-1')$$, 'La pide de nuevo');
reset role;
select pg_temp.pasan(1, interval '10 minutes');
set local role service_role;
select is_empty('select pg_temp.comprobar(1)', 'A los 10 minutos ya venció');
select is(pg_temp.estado(1), '0 0 t', 'Vencida también es un fallo');
reset role;

-- ---------------------------------------------------------------------------
-- Vincular
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok($$select pg_temp.iniciar(2, 'r-2')$$, 'Inicia para vincular');
reset role;
select pg_temp.pasan(2, interval '6 minutes');
set local role service_role;
select results_eq('select pg_temp.comprobar(2)', $$values ('r-2')$$, 'Comprueba');
select lives_ok($$select pg_temp.vincular(2, 'r-2')$$, 'Vincula');
select is_empty('select * from public.leer_verificacion_riot(pg_temp.u(2))',
  'Vincular consume la verificación');
select throws_ok($$select pg_temp.iniciar(2, 'r-9')$$, 'P0001',
  'Ya tienes una cuenta vinculada en ese servidor; desvincúlala antes',
  'Una cuenta vinculada por servidor');
select throws_ok($$select pg_temp.iniciar(3, 'r-2')$$, 'P0001',
  'Esa cuenta de Riot ya está vinculada a otro perfil', 'No se pide una cuenta ajena');
reset role;

select is(pg_temp.ultimo(2), now() - interval '6 minutes', 'Vincular conserva el último intento');

select pg_temp.como(2);
select lives_ok('select public.desvincular_cuenta_riot((select c.id from public.cuentas_riot c where c.perfil_id = (select auth.uid())))', 'El dueño desvincula');
reset role;
select is(pg_temp.ultimo(2), now() - interval '6 minutes', 'Desvincular también');

set local role service_role;
select lives_ok($$select pg_temp.iniciar(3, 'r-2')$$, 'Suelta, otro la puede pedir');
reset role;

-- ---------------------------------------------------------------------------
-- Anonimización
-- ---------------------------------------------------------------------------

select pg_temp.pasan(3, interval '6 minutes');
set local role service_role;
select lives_ok('select public.anonimizar_perfil(pg_temp.u(3))', 'Anonimiza a 3');
select is_empty('select * from public.leer_verificacion_riot(pg_temp.u(3))',
  'Anonimizar borra la verificación pendiente');
select throws_ok('select pg_temp.comprobar(3)', 'P0001', 'El perfil no existe',
  'Un perfil anonimizado no comprueba');
select throws_ok('select pg_temp.intentar(3)', 'P0001', 'El perfil no existe',
  'Ni busca otra');
select throws_ok($$select pg_temp.iniciar(3, 'r-3')$$, 'P0001', 'El perfil no existe',
  'Ni inicia con un intento anterior');
reset role;
select is_empty($$select 1 from privado.verificaciones_riot
  where perfil_id = pg_temp.u(3) and num_nonnulls(puuid, nombre_juego, etiqueta) > 0$$,
  'No quedan datos de Riot');

select * from finish();
rollback;
