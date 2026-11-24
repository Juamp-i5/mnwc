begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. El 1 es un usuario normal, el 2 admin, el 3 capitán, el 4
-- tiene el rol revocado, el 5 es un admin anonimizado y el 6 no tiene perfil.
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

-- Datos válidos de un torneo gratis, con los cambios que se pidan.
create function pg_temp.datos(p_cambios jsonb default '{}') returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'nombre', 'Copa de prueba', 'descripcion', null,
    'formato', 'eliminacion_directa', 'rango_min_id', null, 'rango_max_id', null,
    'tipo_horario', 'fijo',
    'inscripcion_abre_en', now() + interval '1 day',
    'inscripcion_cierra_en', now() + interval '8 days',
    'inicio_en', now() + interval '9 days',
    'cupo_equipos', 16, 'minimo_equipos', 4, 'cuota_centavos', 0,
    'tipo_bolsa', 'fija', 'bolsa_fija_centavos', 0, 'bolsa_variable_pb', null
  ) || p_cambios
$$;

create function pg_temp.torneo(p_slug text) returns bigint language sql stable as
$$ select id from public.torneos where slug = p_slug $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'u' || n || '@prueba.test' from generate_series(1, 6) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'torneo_usuario' || n from generate_series(1, 5) n;
insert into privado.roles_plataforma (perfil_id, rol) values
  (pg_temp.u(2), 'admin'), (pg_temp.u(5), 'admin');
insert into privado.roles_plataforma (perfil_id, rol, revocado_en)
values (pg_temp.u(4), 'admin', now());
update public.perfiles set anonimizado_en = now() where id = pg_temp.u(5);

select pg_temp.como(3);
select lives_ok($$select public.crear_equipo('Equipo torneo', 'prueba-equipo-torneo', 'titular', 'mid')$$,
  'El capitán tiene un equipo');
reset role;

-- ---------------------------------------------------------------------------
-- Estructura
-- ---------------------------------------------------------------------------

select is_empty($$
  select t.t, r.r, p.p
  from (values ('public.torneos'), ('public.premios_torneo')) t (t)
  cross join (values ('anon'), ('authenticated'), ('service_role')) r (r)
  cross join (values ('insert'), ('update'), ('delete'), ('truncate')) p (p)
  where has_table_privilege(r.r, t.t, p.p)
$$, 'Nadie escribe directo en torneos');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado'
    and p.proname in ('exigir_admin', 'bloquear_torneo', 'auditar_torneo', 'exigir_publicable')
    and has_function_privilege('authenticated', p.oid, 'execute')
$$, 'Un usuario no ejecuta las funciones internas de torneos');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privado')
    and p.proname in ('crear_torneo', 'editar_torneo', 'publicar_torneo', 'cancelar_torneo')
    and (has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('service_role', p.oid, 'execute'))
$$, 'Ni anónimo ni el servidor administran torneos');

-- ---------------------------------------------------------------------------
-- Quién es admin
-- ---------------------------------------------------------------------------

select pg_temp.como();
select throws_ok('select public.es_admin()', '42501', null, 'Anónimo no pregunta si es admin');
reset role;
select pg_temp.como(1);
select is(public.es_admin(), false, 'Un usuario normal no es admin');
reset role;
select pg_temp.como(2);
select is(public.es_admin(), true, 'El admin sí');
reset role;

-- ---------------------------------------------------------------------------
-- Crear
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select lives_ok($$select public.crear_torneo('prueba-copa', pg_temp.datos('{"nombre": "  Copa  "}'))$$,
  'El admin crea un torneo');
select lives_ok($$select public.crear_torneo('prueba-borrador', pg_temp.datos())$$,
  'El nombre de un torneo se puede repetir');
select results_eq($$
  select nombre, estado, region, moneda, publicado_en, creado_por
  from public.torneos where slug = 'prueba-copa'
$$, $$values ('Copa'::text, 'borrador'::text, 'LAN'::text, 'USD'::text, null::timestamptz, pg_temp.u(2))$$,
  'Nace en borrador, en LAN y USD, con el nombre sin espacios');
select results_eq($$
  select lugar, porcentaje_pb from public.premios_torneo
  where torneo_id = pg_temp.torneo('prueba-copa')
$$, $$values (1, 10000)$$, 'El 1.º se lleva todo');

select lives_ok($$select public.crear_torneo('prueba-forzado', pg_temp.datos(
  '{"id": 1, "estado": "publicado", "region": "NA", "moneda": "EUR",
    "publicado_en": "2026-01-01", "creado_por": "00000000-0000-0000-0000-000000000001"}'))$$,
  'Los campos de más no fallan');
select results_eq($$
  select estado, region, moneda, publicado_en, creado_por
  from public.torneos where slug = 'prueba-forzado'
$$, $$values ('borrador'::text, 'LAN'::text, 'USD'::text, null::timestamptz, pg_temp.u(2))$$,
  'Los datos no fijan estado, región, moneda, publicación ni autor');

select throws_ok($$select public.crear_torneo('prueba-copa', pg_temp.datos())$$,
  '23505', null, 'El slug no se repite');
select throws_ok($$select public.crear_torneo('Mal Slug', pg_temp.datos())$$,
  '23514', null, 'El slug debe ser válido');
reset role;

create function pg_temp.rechaza(p_cambios jsonb, p_descripcion text) returns text
language sql as $$
  select throws_ok(format('select public.crear_torneo(%L, pg_temp.datos(%L))',
    'prueba-rechazado', p_cambios), '23514', null, p_descripcion)
$$;

select pg_temp.como(2);
select pg_temp.rechaza('{"nombre": " ab "}', 'Nombre corto');
select pg_temp.rechaza(jsonb_build_object('nombre', repeat('a', 81)), 'Nombre largo');
select pg_temp.rechaza(jsonb_build_object('descripcion', repeat('a', 5001)), 'Descripción larga');
select pg_temp.rechaza('{"formato": "otro"}', 'Formato desconocido');
select pg_temp.rechaza('{"tipo_horario": "otro"}', 'Horario desconocido');
select pg_temp.rechaza('{"tipo_bolsa": "otra"}', 'Tipo de bolsa desconocido');
select pg_temp.rechaza('{"rango_min_id": 10, "rango_max_id": 9}', 'Rango mínimo sobre el máximo');
select pg_temp.rechaza(jsonb_build_object('inscripcion_abre_en', now() + interval '8 days'),
  'La inscripción abre antes de cerrar');
select pg_temp.rechaza(jsonb_build_object('inicio_en', now() + interval '7 days'),
  'La inscripción cierra antes de empezar');
-- Riot pide 20 participantes: 4 equipos de 5 [S32].
select pg_temp.rechaza('{"minimo_equipos": 3}', 'Mínimo menor que 4');
select pg_temp.rechaza('{"cupo_equipos": 3, "minimo_equipos": 3}', 'Cupo menor que 4');
select pg_temp.rechaza('{"cupo_equipos": 8, "minimo_equipos": 9}', 'Mínimo mayor que el cupo');
select pg_temp.rechaza('{"cuota_centavos": -1}', 'Cuota negativa');
select pg_temp.rechaza('{"bolsa_fija_centavos": null}', 'Bolsa fija sin monto');
select pg_temp.rechaza('{"bolsa_fija_centavos": -1}', 'Bolsa fija negativa');
select pg_temp.rechaza('{"bolsa_variable_pb": 7000}', 'Bolsa fija con porcentaje');
-- Riot pide que al menos el 70 % de las inscripciones vaya a la bolsa.
select pg_temp.rechaza('{"cuota_centavos": 1000, "bolsa_fija_centavos": 11199}',
  'Bolsa fija menor que el 70 % de cuota por cupo');
select pg_temp.rechaza('{"tipo_bolsa": "variable", "bolsa_fija_centavos": null,
  "bolsa_variable_pb": 6999, "cuota_centavos": 1000}', 'Bolsa variable menor que el 70 %');
select pg_temp.rechaza('{"tipo_bolsa": "variable", "bolsa_fija_centavos": null,
  "bolsa_variable_pb": 10001, "cuota_centavos": 1000}', 'Bolsa variable mayor que el 100 %');
select pg_temp.rechaza('{"tipo_bolsa": "variable", "bolsa_fija_centavos": null,
  "bolsa_variable_pb": null, "cuota_centavos": 1000}', 'Bolsa variable sin porcentaje');
select pg_temp.rechaza('{"tipo_bolsa": "variable", "bolsa_fija_centavos": 0,
  "bolsa_variable_pb": 7000, "cuota_centavos": 1000}', 'Bolsa variable con monto');
select pg_temp.rechaza('{"tipo_bolsa": "variable", "bolsa_fija_centavos": null,
  "bolsa_variable_pb": 7000}', 'Bolsa variable sin cuota');
select throws_ok($$select public.crear_torneo('prueba-rechazado',
  pg_temp.datos('{"minimo_equipos": null}'))$$, '23502', null, 'El mínimo es obligatorio');
select throws_ok($$select public.crear_torneo('prueba-rechazado',
  pg_temp.datos('{"rango_min_id": 99}'))$$, '23503', null, 'El rango debe existir');

select lives_ok($$select public.crear_torneo('prueba-cuota',
  pg_temp.datos('{"cuota_centavos": 1000, "bolsa_fija_centavos": 11200}'))$$,
  'Bolsa fija del 70 % exacto');
select lives_ok($$select public.crear_torneo('prueba-variable', pg_temp.datos(
  '{"tipo_bolsa": "variable", "bolsa_fija_centavos": null, "bolsa_variable_pb": 7000,
    "cuota_centavos": 1000, "cupo_equipos": 4, "rango_min_id": 9, "rango_max_id": 9}'))$$,
  'Bolsa variable del 70 %, cupo de 4 y un solo rango');
reset role;

-- ---------------------------------------------------------------------------
-- Quién administra: ni anónimo, ni usuario, ni capitán, ni quien fue admin
-- ---------------------------------------------------------------------------

select pg_temp.como();
select throws_ok($$select public.crear_torneo('prueba-ajeno', pg_temp.datos())$$,
  '42501', null, 'Anónimo no crea');
reset role;

create function pg_temp.no_administra(n int, p_quien text) returns setof text
language plpgsql as $$
declare
  v_id bigint := pg_temp.torneo('prueba-copa');
begin
  perform pg_temp.como(n);
  return next throws_ok($q$select public.crear_torneo('prueba-ajeno', pg_temp.datos())$q$,
    '42501', null, p_quien || ' no crea');
  return next throws_ok(format('select public.editar_torneo(%s, pg_temp.datos())', v_id),
    '42501', null, p_quien || ' no edita');
  return next throws_ok(format('select public.publicar_torneo(%s)', v_id),
    '42501', null, p_quien || ' no publica');
  return next throws_ok(format('select public.cancelar_torneo(%s, %L)', v_id, 'motivo'),
    '42501', null, p_quien || ' no cancela');
  perform set_config('role', 'postgres', true);
end $$;

select pg_temp.no_administra(1, 'Un usuario');
select pg_temp.no_administra(3, 'Un capitán');
select pg_temp.no_administra(4, 'Un admin revocado');
select pg_temp.no_administra(5, 'Un admin anonimizado');
select pg_temp.no_administra(6, 'Alguien sin perfil');

-- ---------------------------------------------------------------------------
-- Los borradores solo los ve un admin
-- ---------------------------------------------------------------------------

create function pg_temp.visibles() returns text language sql stable as $$
  select coalesce(string_agg(slug, ',' order by slug), '')
  from public.torneos where slug like 'prueba-%'
$$;
create function pg_temp.premios_visibles(p_id bigint) returns bigint language sql stable as
$$ select count(*) from public.premios_torneo where torneo_id = p_id $$;
create temp table t as select id, slug from public.torneos where slug like 'prueba-%';
grant select on t to anon, authenticated;

select pg_temp.como();
select is(pg_temp.visibles(), '', 'Anónimo no ve borradores');
select is((select sum(pg_temp.premios_visibles(id)) from t), 0::numeric,
  'Anónimo no ve premios de borradores');
reset role;
select pg_temp.como(1);
select is(pg_temp.visibles(), '', 'Un usuario no ve borradores');
select is((select sum(pg_temp.premios_visibles(id)) from t), 0::numeric,
  'Un usuario no ve premios de borradores');
reset role;
select pg_temp.como(2);
select is(pg_temp.visibles(),
  'prueba-borrador,prueba-copa,prueba-cuota,prueba-forzado,prueba-variable',
  'El admin ve los borradores');
select is((select sum(pg_temp.premios_visibles(id)) from t), 5::numeric,
  'El admin ve sus premios');
reset role;

-- ---------------------------------------------------------------------------
-- Publicar
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select lives_ok($$select public.publicar_torneo(pg_temp.torneo('prueba-copa'))$$,
  'El admin publica');
select results_eq($$
  select estado, publicado_en = now() from public.torneos where slug = 'prueba-copa'
$$, $$values ('publicado'::text, true)$$, 'Queda publicado');
select throws_ok($$select public.publicar_torneo(pg_temp.torneo('prueba-copa'))$$,
  'P0001', 'Solo se publica un borrador', 'No se publica dos veces');
select throws_ok($$select public.publicar_torneo(0)$$,
  'P0001', 'El torneo no existe', 'No se publica uno que no existe');
select throws_ok($$select public.publicar_torneo(pg_temp.torneo('prueba-cuota'))$$,
  'P0001', 'Todavía no se pueden publicar torneos con cuota', 'Con cuota no se publica');
select throws_ok($$select public.publicar_torneo(pg_temp.torneo('prueba-variable'))$$,
  'P0001', 'Todavía no se pueden publicar torneos con cuota', 'Con bolsa variable tampoco');
select lives_ok($$select public.crear_torneo('prueba-viejo', pg_temp.datos(jsonb_build_object(
  'inscripcion_abre_en', now() - interval '2 days',
  'inscripcion_cierra_en', now() - interval '1 second')))$$, 'Se guarda un borrador atrasado');
select throws_ok($$select public.publicar_torneo(pg_temp.torneo('prueba-viejo'))$$,
  'P0001', 'El cierre de inscripciones ya pasó', 'Con la inscripción cerrada no se publica');
reset role;

update public.premios_torneo set porcentaje_pb = 9999
where torneo_id = pg_temp.torneo('prueba-borrador');
select pg_temp.como(2);
select throws_ok($$select public.publicar_torneo(pg_temp.torneo('prueba-borrador'))$$,
  'P0001', 'Los premios deben sumar 100 %', 'Los premios deben sumar el 100 %');
reset role;
update public.premios_torneo set porcentaje_pb = 10000
where torneo_id = pg_temp.torneo('prueba-borrador');

select pg_temp.como();
select is(pg_temp.visibles(), 'prueba-copa', 'Anónimo solo ve el publicado');
select is((select sum(pg_temp.premios_visibles(id)) from t), 1::numeric,
  'Anónimo solo ve el premio del publicado');
reset role;
select pg_temp.como(1);
select is(pg_temp.visibles(), 'prueba-copa', 'Un usuario solo ve el publicado');
reset role;

-- ---------------------------------------------------------------------------
-- Editar
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select lives_ok($$select public.editar_torneo(pg_temp.torneo('prueba-borrador'),
  pg_temp.datos('{"nombre": "Editado", "cuota_centavos": 1000, "bolsa_fija_centavos": 11200,
    "estado": "publicado", "slug": "robado"}'))$$, 'Se edita un borrador');
select results_eq($$
  select nombre, cuota_centavos, estado from public.torneos where slug = 'prueba-borrador'
$$, $$values ('Editado'::text, 1000::bigint, 'borrador'::text)$$,
  'Cambian los datos, pero no el estado ni el slug');
select lives_ok($$select public.editar_torneo(pg_temp.torneo('prueba-copa'),
  pg_temp.datos('{"nombre": "Copa nueva", "cupo_equipos": 8}'))$$, 'Se edita un publicado');
select results_eq($$
  select nombre, cupo_equipos, publicado_en = now() from public.torneos where slug = 'prueba-copa'
$$, $$values ('Copa nueva'::text, 8, true)$$, 'El publicado cambia y sigue publicado');
select throws_ok($$select public.editar_torneo(pg_temp.torneo('prueba-copa'),
  pg_temp.datos('{"cuota_centavos": 100, "bolsa_fija_centavos": 100000}'))$$,
  'P0001', 'Todavía no se pueden publicar torneos con cuota',
  'Editar no le pone cuota a un publicado');
select throws_ok($$select public.editar_torneo(pg_temp.torneo('prueba-copa'),
  pg_temp.datos(jsonb_build_object('inscripcion_abre_en', now() - interval '2 days',
    'inscripcion_cierra_en', now() - interval '1 day')))$$,
  'P0001', 'El cierre de inscripciones ya pasó', 'Editar no cierra en el pasado');
select throws_ok($$select public.editar_torneo(0, pg_temp.datos())$$,
  'P0001', 'El torneo no existe', 'No se edita uno que no existe');
select throws_ok($$select public.editar_torneo(pg_temp.torneo('prueba-copa'),
  pg_temp.datos('{"minimo_equipos": 3}'))$$, '23514', null, 'Editar respeta las reglas');
reset role;

-- Con la inscripción ya cerrada se puede corregir lo demás.
update public.torneos set
  inscripcion_abre_en = now() - interval '3 days',
  inscripcion_cierra_en = now() - interval '1 day'
where slug = 'prueba-copa';
select pg_temp.como(2);
select lives_ok($$select public.editar_torneo(pg_temp.torneo('prueba-copa'),
  pg_temp.datos(jsonb_build_object('nombre', 'Corregido',
    'inscripcion_abre_en', now() - interval '3 days',
    'inscripcion_cierra_en', now() - interval '1 day')))$$,
  'Con la inscripción cerrada se corrige el nombre');
reset role;

-- ---------------------------------------------------------------------------
-- Cancelar
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok($$select public.cancelar_torneo(pg_temp.torneo('prueba-copa'), '  ')$$,
  'P0001', 'El motivo es obligatorio', 'Cancelar exige un motivo');
select lives_ok($$select public.cancelar_torneo(pg_temp.torneo('prueba-copa'), ' Sin sede ')$$,
  'Se cancela un publicado');
select lives_ok($$select public.cancelar_torneo(pg_temp.torneo('prueba-borrador'), 'Error')$$,
  'Se cancela un borrador');
select throws_ok($$select public.cancelar_torneo(pg_temp.torneo('prueba-copa'), 'Otra vez')$$,
  'P0001', 'El torneo ya terminó o está cancelado', 'No se cancela dos veces');
select throws_ok($$select public.editar_torneo(pg_temp.torneo('prueba-copa'), pg_temp.datos())$$,
  'P0001', 'El torneo ya no se puede editar', 'Un cancelado no se edita');
select throws_ok($$select public.publicar_torneo(pg_temp.torneo('prueba-borrador'))$$,
  'P0001', 'Solo se publica un borrador', 'Un cancelado no se publica');
reset role;

update public.torneos set estado = 'en_curso', publicado_en = now() where slug = 'prueba-forzado';
select pg_temp.como(2);
select throws_ok($$select public.editar_torneo(pg_temp.torneo('prueba-forzado'), pg_temp.datos())$$,
  'P0001', 'El torneo ya no se puede editar', 'Uno en curso no se edita');
select lives_ok($$select public.cancelar_torneo(pg_temp.torneo('prueba-forzado'), 'Fallo')$$,
  'Uno en curso se cancela');
reset role;

update public.torneos set estado = 'finalizado', publicado_en = now() where slug = 'prueba-cuota';
select pg_temp.como(2);
select throws_ok($$select public.cancelar_torneo(pg_temp.torneo('prueba-cuota'), 'Tarde')$$,
  'P0001', 'El torneo ya terminó o está cancelado', 'Uno finalizado no se cancela');
reset role;

select pg_temp.como();
select is(pg_temp.visibles(), 'prueba-copa,prueba-cuota,prueba-forzado',
  'Un publicado cancelado sigue visible; un borrador cancelado, no');
reset role;

select throws_ok($$update public.torneos set publicado_en = null where slug = 'prueba-cuota'$$,
  '23514', null, 'Un finalizado tiene fecha de publicación');
select throws_ok($$update public.torneos set publicado_en = now() where slug = 'prueba-variable'$$,
  '23514', null, 'Un borrador no tiene fecha de publicación');

-- ---------------------------------------------------------------------------
-- Auditoría
-- ---------------------------------------------------------------------------

select results_eq($$
  select accion, motivo, actor_id from privado.auditoria
  where tabla = 'torneos' and registro_id = pg_temp.torneo('prueba-copa')::text
  order by id
$$, $$values
  ('crear_torneo'::text, null::text, pg_temp.u(2)),
  ('publicar_torneo', null, pg_temp.u(2)),
  ('editar_torneo', null, pg_temp.u(2)),
  ('editar_torneo', null, pg_temp.u(2)),
  ('cancelar_torneo', 'Sin sede', pg_temp.u(2))
$$, 'Cada cambio queda auditado y los rechazados no');
select results_eq($$
  select antes ->> 'cupo_equipos', despues ->> 'cupo_equipos' from privado.auditoria
  where tabla = 'torneos' and registro_id = pg_temp.torneo('prueba-copa')::text
    and accion = 'editar_torneo' order by id limit 1
$$, $$values ('16'::text, '8'::text)$$, 'La auditoría guarda el antes y el después');

select * from finish();
rollback;
