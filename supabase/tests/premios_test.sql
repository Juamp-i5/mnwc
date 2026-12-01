begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Equipos 1..4 en dos torneos de eliminación directa (BO1):
--   "fija": gratis, bolsa fija de 100 USD, el 1.º se lleva todo.
--   "variable": cuota de 10 USD y 70 % a la bolsa (28 USD), repartida
--   33.33 % al 1.º y 66.67 % al 2.º para probar el redondeo.
-- El capitán del equipo n es 10 n + 1. El 2 es admin; el 1, un usuario normal.
-- En los dos gana el 1 y el 2 es finalista.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0013-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.equipo(n int) returns bigint language sql stable as
$$ select id from public.equipos where slug = 'prueba-premio-' || n $$;

create function pg_temp.torneo(p_slug text) returns bigint language sql stable security definer as
$$ select id from public.torneos where slug = 'prueba-premio-' || p_slug $$;

create function pg_temp.part(p_slug text, n int) returns bigint language sql stable security definer as $$
  select pe.id from public.participantes_etapa pe
  join public.inscripciones i on i.id = pe.inscripcion_id
  where i.torneo_id = pg_temp.torneo(p_slug) and i.equipo_id = pg_temp.equipo(n) $$;

create function pg_temp.jugar(p_slug text, x int, y int, p_ganador int) returns void
language plpgsql as $$
declare
  v_partido public.partidos;
  v_capitan int;
begin
  select * into v_partido from public.partidos
  where torneo_id = pg_temp.torneo(p_slug)
    and pg_temp.part(p_slug, x) in (participante_a_id, participante_b_id)
    and pg_temp.part(p_slug, y) in (participante_a_id, participante_b_id);
  foreach v_capitan in array array[x * 10 + 1, y * 10 + 1] loop
    perform pg_temp.como(v_capitan);
    perform public.reportar_resultado(v_partido.id, pg_temp.part(p_slug, p_ganador),
      case when v_partido.participante_a_id = pg_temp.part(p_slug, p_ganador) then 1 else 0 end::smallint,
      case when v_partido.participante_a_id = pg_temp.part(p_slug, p_ganador) then 0 else 1 end::smallint);
    reset role;
  end loop;
end $$;

-- Inicia, juega (gana el 1, finalista el 2) y finaliza.
create function pg_temp.completar(p_slug text) returns void language plpgsql as $$
begin
  perform pg_temp.como(2);
  perform public.iniciar_torneo(pg_temp.torneo(p_slug), jsonb_build_object(
    'mejor_de', 1, 'mejor_de_final', 1,
    'participantes', (select jsonb_agg(jsonb_build_object('inscripcion_id', i.id, 'semilla', n))
      from generate_series(1, 4) n
      join public.inscripciones i
        on i.torneo_id = pg_temp.torneo(p_slug) and i.equipo_id = pg_temp.equipo(n)),
    'partidos', $j$[
      {"clave": 1, "ronda": 1, "posicion": 1, "a": 1, "b": 4, "ganador": 3, "lado_ganador": "a"},
      {"clave": 2, "ronda": 1, "posicion": 2, "a": 2, "b": 3, "ganador": 3, "lado_ganador": "b"},
      {"clave": 3, "ronda": 2, "posicion": 1}
    ]$j$::jsonb));
  reset role;
  perform pg_temp.jugar(p_slug, 1, 4, 1);
  perform pg_temp.jugar(p_slug, 2, 3, 2);
  perform pg_temp.jugar(p_slug, 1, 2, 1);
  perform pg_temp.como(2);
  perform public.finalizar_torneo(pg_temp.torneo(p_slug));
  reset role;
end $$;

create function pg_temp.premios(p_slug text) returns text language sql stable security definer as $$
  select string_agg(pr.lugar || ':' || right(pf.nombre_usuario, 2) || ':' || pp.monto_centavos
    || ':' || pp.estado, ' ' order by pr.lugar)
  from public.pagos_premios pp
  join public.premios_torneo pr on pr.id = pp.premio_torneo_id
  join public.perfiles pf on pf.id = pp.beneficiario_id
  where pp.torneo_id = pg_temp.torneo(p_slug) $$;

create function pg_temp.pago(p_slug text, p_lugar int default 1) returns bigint
language sql stable security definer as $$
  select pp.id from public.pagos_premios pp
  join public.premios_torneo pr on pr.id = pp.premio_torneo_id
  where pp.torneo_id = pg_temp.torneo(p_slug) and pr.lugar = p_lugar $$;

create function pg_temp.ruta(p_pago bigint, p_ext text default 'pdf') returns text language sql immutable as
$$ select p_pago || '/0b6c5d2a-1f3e-4c5b-9a7d-2e8f1c0b4a6d.' || p_ext $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'pre' || n || '@prueba.test' from unnest(array[1, 2, 11, 21, 31, 41]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_pre' || n from unnest(array[1, 2, 11, 21, 31, 41]) n;
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(2), 'admin');
insert into public.equipos (nombre, slug, creado_por)
select 'Prueba premio ' || n, 'prueba-premio-' || n, pg_temp.u(n * 10 + 1) from generate_series(1, 4) n;
insert into public.jugadores_equipos
  (equipo_id, perfil_id, tipo, rol_juego, es_capitan, cargo, creado_por)
select pg_temp.equipo(n), pg_temp.u(n * 10 + 1), 'titular', 'mid', true, 'propietario', pg_temp.u(n * 10 + 1)
from generate_series(1, 4) n;

insert into public.torneos (nombre, slug, formato, tipo_horario, inscripcion_abre_en,
  inscripcion_cierra_en, inicio_en, cupo_equipos, minimo_equipos, cuota_centavos,
  tipo_bolsa, bolsa_fija_centavos, bolsa_variable_pb, estado, publicado_en, creado_por)
values
  ('Fija', 'prueba-premio-fija', 'eliminacion_directa', 'fijo', now() - interval '3 days',
    now() - interval '2 hours', now() - interval '1 hour', 8, 4, 0, 'fija', 10000, null,
    'publicado', now(), pg_temp.u(2)),
  ('Variable', 'prueba-premio-variable', 'eliminacion_directa', 'fijo', now() - interval '3 days',
    now() - interval '2 hours', now() - interval '1 hour', 8, 4, 1000, 'variable', null, 7000,
    'publicado', now(), pg_temp.u(2));
insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
values (pg_temp.torneo('fija'), 1, 10000, pg_temp.u(2)),
  (pg_temp.torneo('variable'), 1, 3333, pg_temp.u(2)),
  (pg_temp.torneo('variable'), 2, 6667, pg_temp.u(2));
insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
select pg_temp.torneo(s), pg_temp.equipo(n), pg_temp.u(n * 10 + 1)
from generate_series(1, 4) n cross join unnest(array['fija', 'variable']) s;

-- ---------------------------------------------------------------------------
-- Al finalizar se fijan los premios
-- ---------------------------------------------------------------------------

select lives_ok($$select pg_temp.completar('fija')$$, 'Se juega y finaliza la fija');
select is(pg_temp.premios('fija'), '1:11:10000:pendiente',
  'La bolsa fija entera al capitán del campeón');
select lives_ok($$select pg_temp.completar('variable')$$, 'Y la variable');
-- 4 × 10 USD × 70 % = 28 USD. 33.33 % = 9.3324 y 66.67 % = 18.6676: se
-- redondea hacia abajo y el centavo que sobra va al 1.º.
select is(pg_temp.premios('variable'), '1:11:934:pendiente 2:21:1866:pendiente',
  'La variable, repartida, con el sobrante al 1.º');

-- ---------------------------------------------------------------------------
-- Quién los ve
-- ---------------------------------------------------------------------------

select pg_temp.como(11);
select is((select count(*) from public.pagos_premios), 2::bigint, 'El capitán ve los suyos');
reset role;
select pg_temp.como(31);
select is((select count(*) from public.pagos_premios), 0::bigint, 'Otro capitán no ve ninguno');
reset role;
select pg_temp.como(2);
select is((select count(*) from public.pagos_premios
  where torneo_id in (pg_temp.torneo('fija'), pg_temp.torneo('variable'))), 3::bigint,
  'El admin ve todos');
reset role;
select is_empty($$
  select r.r, p.p from (values ('anon'), ('authenticated'), ('service_role')) r (r)
  cross join (values ('insert'), ('update'), ('delete'), ('truncate')) p (p)
  where has_table_privilege(r.r, 'public.pagos_premios', p.p)
$$, 'Nadie escribe directo en pagos_premios');

-- ---------------------------------------------------------------------------
-- Comprobante, pagado y verificado
-- ---------------------------------------------------------------------------

create function pg_temp.subir(p_usuario int, p_ruta text) returns void language plpgsql as $$
begin
  perform pg_temp.como(p_usuario);
  insert into storage.objects (bucket_id, name) values ('comprobantes', p_ruta);
  reset role;
end $$;

create function pg_temp.visibles(p_usuario int) returns bigint language plpgsql as $$
declare
  v_total bigint;
begin
  perform pg_temp.como(p_usuario);
  select count(*) into v_total from storage.objects where bucket_id = 'comprobantes';
  reset role;
  return v_total;
end $$;

select is((select public from storage.buckets where id = 'comprobantes'), false,
  'El bucket de comprobantes es privado');
select throws_ok(format('select pg_temp.subir(11, %L)', pg_temp.ruta(pg_temp.pago('fija'))),
  '42501', null, 'El capitán no sube comprobantes');
select lives_ok(format('select pg_temp.subir(2, %L)', pg_temp.ruta(pg_temp.pago('fija'))),
  'El admin sube el comprobante');
select is(pg_temp.visibles(11), 1::bigint, 'El beneficiario lo ve');
select is(pg_temp.visibles(21), 0::bigint, 'Otro capitán no');

select pg_temp.como(11);
select throws_ok(format('select public.marcar_premio_pagado(%s, %L)', pg_temp.pago('fija'),
  pg_temp.ruta(pg_temp.pago('fija'))), '42501', null, 'El capitán no lo marca pagado');
reset role;
select pg_temp.como(2);
select throws_ok(format('select public.marcar_premio_pagado(%s, null)', pg_temp.pago('fija')),
  'P0001', 'Sube el comprobante del pago', 'Sin comprobante no se marca pagado');
select throws_ok(format('select public.marcar_premio_pagado(%s, %L)', pg_temp.pago('fija'),
  pg_temp.ruta(pg_temp.pago('variable'))), '23514', null, 'El comprobante va en su carpeta');
select throws_ok(format('select public.verificar_premio(%s)', pg_temp.pago('fija')), 'P0001',
  'Solo se verifica un premio pagado', 'Sin pagar no se verifica');
select lives_ok(format('select public.marcar_premio_pagado(%s, %L)', pg_temp.pago('fija'),
  pg_temp.ruta(pg_temp.pago('fija'))), 'El admin lo marca pagado');
select lives_ok(format('select public.verificar_premio(%s)', pg_temp.pago('fija')),
  'Y lo verifica');
reset role;
select is(pg_temp.premios('fija'), '1:11:10000:verificado', 'Queda verificado');
select results_eq(format($$select pagado_por, verificado_por from public.pagos_premios
  where id = %s$$, pg_temp.pago('fija')),
  $$values (pg_temp.u(2), pg_temp.u(2))$$, 'Con quién pagó y quién verificó');
select is((select count(*) from privado.auditoria where tabla = 'pagos_premios'
  and registro_id = pg_temp.pago('fija')::text), 2::bigint, 'Las dos acciones quedan auditadas');
select is((select count(*) from public.notificaciones
  where pago_premio_id = pg_temp.pago('fija') and tipo = 'premio_pagado'), 1::bigint,
  'Se avisa al capitán que se pagó');

-- ---------------------------------------------------------------------------
-- Anular: con motivo; un verificado ya no se anula
-- ---------------------------------------------------------------------------

select pg_temp.como(2);
select throws_ok(format('select public.anular_premio(%s, %L)', pg_temp.pago('fija'), 'x'), 'P0001',
  'Un premio verificado no se anula', 'Verificado, no se anula');
select throws_ok(format('select public.anular_premio(%s, null)', pg_temp.pago('variable', 2)),
  'P0001', 'El motivo es obligatorio', 'Anular pide motivo');
select lives_ok(format('select public.anular_premio(%s, %L)', pg_temp.pago('variable', 2),
  'Cuenta equivocada'), 'El admin anula un premio pendiente');
reset role;
select is(pg_temp.premios('variable'), '1:11:934:pendiente 2:21:1866:anulado', 'Queda anulado');

select * from finish();
rollback;
