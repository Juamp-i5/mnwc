-- Verificación de una cuenta de Riot con un ícono de invocador.
-- El porqué de cada decisión está en docs/modelo-base-datos.md (D14).

-- ---------------------------------------------------------------------------
-- Tabla
-- ---------------------------------------------------------------------------

-- Una fila por perfil: su último intento y la verificación pendiente, si hay.
-- No es historial; el vínculo ya se audita en cuentas_riot.
create table privado.verificaciones_riot (
  perfil_id uuid primary key references public.perfiles (id),
  ultimo_intento_en timestamptz not null default now(),
  puuid text,
  nombre_juego text,
  etiqueta text,
  region text,
  icono_id smallint,
  comprobaciones smallint,
  siguiente_en timestamptz,
  vence_en timestamptz,
  constraint verificaciones_riot_pendiente_ck check (
    num_nulls(puuid, nombre_juego, etiqueta, region, icono_id,
      comprobaciones, siguiente_en, vence_en) in (0, 8)
  ),
  -- La primera y un reintento.
  constraint verificaciones_riot_comprobaciones_ck check (comprobaciones between 0 and 2),
  constraint verificaciones_riot_puuid_ck check (char_length(puuid) between 1 and 100),
  constraint verificaciones_riot_nombre_juego_ck
    check (char_length(nombre_juego) between 1 and 16),
  constraint verificaciones_riot_etiqueta_ck check (char_length(etiqueta) between 1 and 5),
  constraint verificaciones_riot_region_ck check (region in ('LAN')),
  -- 0 a 28: los iniciales, que todas las cuentas tienen.
  constraint verificaciones_riot_icono_ck check (icono_id between 0 and 28)
);

alter table privado.verificaciones_riot enable row level security;

-- ---------------------------------------------------------------------------
-- Auxiliares internas: nadie recibe EXECUTE.
-- ---------------------------------------------------------------------------

-- FOR SHARE espera a una anonimización en curso.
create function privado.exigir_perfil_activo(p_perfil_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.perfiles p
  where p.id = p_perfil_id and p.anonimizado_en is null
  for share;
  if not found then
    raise exception 'El perfil no existe';
  end if;
end;
$$;

-- Conserva el último intento: vincular y desvincular no debe quitar la espera.
create function privado.limpiar_verificacion_riot(p_perfil_id uuid) returns void
language sql set search_path = '' as $$
  update privado.verificaciones_riot v
  set puuid = null, nombre_juego = null, etiqueta = null, region = null,
      icono_id = null, comprobaciones = null, siguiente_en = null, vence_en = null
  where v.perfil_id = p_perfil_id;
$$;

-- ---------------------------------------------------------------------------
-- Operaciones. Solo service_role: el servidor habla con la API de Riot.
-- ---------------------------------------------------------------------------

-- Se llama antes de buscar una cuenta en Riot, exista o no: entre una búsqueda
-- y otra hay que esperar 30 segundos.
create function privado.registrar_intento_riot(p_perfil_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c_espera constant interval := interval '30 seconds';
  v_falta interval;
begin
  perform privado.exigir_perfil_activo(p_perfil_id);

  insert into privado.verificaciones_riot as v (perfil_id) values (p_perfil_id)
  on conflict (perfil_id) do update set ultimo_intento_en = now()
  where v.ultimo_intento_en <= now() - c_espera;
  if not found then
    select v.ultimo_intento_en + c_espera - now() into v_falta
    from privado.verificaciones_riot v where v.perfil_id = p_perfil_id;
    raise exception 'Espera % s antes de intentar otra vez',
      ceil(extract(epoch from v_falta))::int;
  end if;
end;
$$;

-- El ícono nunca es el actual: si no, la cuenta de otro se verificaría sola.
create function privado.iniciar_verificacion_riot(
  p_perfil_id uuid, p_puuid text, p_nombre_juego text, p_etiqueta text,
  p_region text, p_icono_actual integer
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil_activo(p_perfil_id);

  if p_icono_actual is null then
    raise exception 'Falta el ícono actual';
  end if;
  perform 1 from public.cuentas_riot c where c.perfil_id = p_perfil_id;
  if found then
    raise exception 'Desvincula tu cuenta actual antes de agregar otra';
  end if;
  -- Aviso temprano; lo garantiza vincular_cuenta_riot.
  perform 1 from public.cuentas_riot c
  where c.puuid = p_puuid and c.perfil_id is not null;
  if found then
    raise exception 'Esa cuenta de Riot ya está vinculada a otro perfil';
  end if;

  update privado.verificaciones_riot v
  set puuid = p_puuid, nombre_juego = p_nombre_juego, etiqueta = p_etiqueta,
      region = p_region, comprobaciones = 0,
      siguiente_en = now() + interval '6 minutes',
      vence_en = now() + interval '10 minutes',
      icono_id = (
        select i from generate_series(0, 28) i
        where i <> p_icono_actual order by random() limit 1
      )
  where v.perfil_id = p_perfil_id;
  if not found then
    raise exception 'Falta registrar el intento';
  end if;
end;
$$;

-- Gasta una comprobación, si ya toca, y devuelve qué comprobar. Sin filas: no
-- toca todavía, ya falló o no hay verificación. Dos pestañas no la repiten.
create function privado.registrar_comprobacion_riot(p_perfil_id uuid)
returns table (
  puuid text, nombre_juego text, etiqueta text, region text, icono_id smallint
)
language sql security definer set search_path = '' as $$
  select privado.exigir_perfil_activo(p_perfil_id);

  update privado.verificaciones_riot v
  set comprobaciones = v.comprobaciones + 1,
      siguiente_en = now() + interval '1 minute'
  where v.perfil_id = p_perfil_id
    and v.comprobaciones < 2 and v.siguiente_en <= now() and v.vence_en > now()
  returning v.puuid, v.nombre_juego, v.etiqueta, v.region, v.icono_id;
$$;

-- Para mostrarla; una fallida se muestra hasta que se pide otra. Los segundos
-- los calcula la base para no depender del reloj del navegador.
create function privado.leer_verificacion_riot(p_perfil_id uuid)
returns table (
  nombre_juego text, etiqueta text, icono_id smallint, comprobaciones smallint,
  siguiente_en timestamptz, espera_s integer, fallida boolean
)
language sql stable security definer set search_path = '' as $$
  select v.nombre_juego, v.etiqueta, v.icono_id, v.comprobaciones, v.siguiente_en,
    case when e.fallida then 0
      else greatest(0, ceil(extract(epoch from v.siguiente_en - now())))::int end,
    e.fallida
  from privado.verificaciones_riot v
  cross join lateral (
    select v.comprobaciones >= 2 or v.vence_en <= now() as fallida
  ) e
  where v.perfil_id = p_perfil_id and v.puuid is not null;
$$;

-- ---------------------------------------------------------------------------
-- Cambios a la fase 1: vincular consume la verificación y soltar la limpia
-- (soltar también corre al anonimizar).
-- ---------------------------------------------------------------------------

create or replace function privado.vincular_cuenta_riot(
  p_perfil_id uuid, p_puuid text, p_nombre_juego text, p_etiqueta text,
  p_region text, p_rango_id smallint, p_metodo text
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_cuenta_id bigint;
  v_anterior uuid;
begin
  perform privado.exigir_perfil_activo(p_perfil_id);

  select c.perfil_id into v_anterior
  from public.cuentas_riot c where c.puuid = p_puuid for update;

  insert into public.cuentas_riot as c (
    perfil_id, puuid, nombre_juego, etiqueta, region, rango_id,
    rango_actualizado_en, verificada_en, metodo_verificacion, creado_por
  ) values (
    p_perfil_id, p_puuid, p_nombre_juego, p_etiqueta, p_region, p_rango_id,
    now(), now(), p_metodo, p_perfil_id
  )
  on conflict (puuid) do update set
    perfil_id = excluded.perfil_id,
    nombre_juego = excluded.nombre_juego,
    etiqueta = excluded.etiqueta,
    region = excluded.region,
    rango_id = excluded.rango_id,
    rango_actualizado_en = now(),
    verificada_en = now(),
    metodo_verificacion = excluded.metodo_verificacion
  where c.perfil_id is null or c.perfil_id = excluded.perfil_id
  returning c.id into v_cuenta_id;

  if v_cuenta_id is null then
    raise exception 'Esa cuenta de Riot ya está vinculada a otro perfil';
  end if;

  perform privado.limpiar_verificacion_riot(p_perfil_id);

  if v_anterior is distinct from p_perfil_id then
    insert into privado.auditoria (actor_id, accion, tabla, registro_id, despues)
    values (p_perfil_id, 'vincular', 'cuentas_riot', v_cuenta_id::text,
      jsonb_build_object('perfil_id', p_perfil_id, 'metodo', p_metodo));
  end if;
  return v_cuenta_id;
end;
$$;

create or replace function privado.soltar_cuenta_riot(p_perfil_id uuid, p_actor_id uuid)
returns boolean
language plpgsql set search_path = '' as $$
declare
  v_cuenta_id bigint;
begin
  perform privado.limpiar_verificacion_riot(p_perfil_id);

  update public.cuentas_riot c
  set perfil_id = null, verificada_en = null, metodo_verificacion = null
  where c.perfil_id = p_perfil_id
  returning c.id into v_cuenta_id;
  if v_cuenta_id is null then
    return false;
  end if;

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes)
  values (p_actor_id, 'desvincular', 'cuentas_riot', v_cuenta_id::text,
    jsonb_build_object('perfil_id', p_perfil_id));
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

create function public.registrar_intento_riot(p_perfil_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select privado.registrar_intento_riot(p_perfil_id); $$;

create function public.iniciar_verificacion_riot(
  p_perfil_id uuid, p_puuid text, p_nombre_juego text, p_etiqueta text,
  p_region text, p_icono_actual integer
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.iniciar_verificacion_riot(
    p_perfil_id, p_puuid, p_nombre_juego, p_etiqueta, p_region, p_icono_actual);
$$;

create function public.registrar_comprobacion_riot(p_perfil_id uuid)
returns table (
  puuid text, nombre_juego text, etiqueta text, region text, icono_id smallint
)
language sql security invoker set search_path = ''
as $$ select * from privado.registrar_comprobacion_riot(p_perfil_id); $$;

create function public.leer_verificacion_riot(p_perfil_id uuid)
returns table (
  nombre_juego text, etiqueta text, icono_id smallint, comprobaciones smallint,
  siguiente_en timestamptz, espera_s integer, fallida boolean
)
language sql stable security invoker set search_path = ''
as $$ select * from privado.leer_verificacion_riot(p_perfil_id); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13). Primero se quita todo; luego se concede lo mínimo.
-- create or replace conserva los permisos de las funciones de la fase 1.
-- ---------------------------------------------------------------------------

revoke all on privado.verificaciones_riot
  from public, anon, authenticated, service_role;

revoke execute on function
  privado.exigir_perfil_activo(uuid),
  privado.limpiar_verificacion_riot(uuid),
  privado.registrar_intento_riot(uuid),
  privado.iniciar_verificacion_riot(uuid, text, text, text, text, integer),
  privado.registrar_comprobacion_riot(uuid),
  privado.leer_verificacion_riot(uuid),
  public.registrar_intento_riot(uuid),
  public.iniciar_verificacion_riot(uuid, text, text, text, text, integer),
  public.registrar_comprobacion_riot(uuid),
  public.leer_verificacion_riot(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  privado.registrar_intento_riot(uuid),
  privado.iniciar_verificacion_riot(uuid, text, text, text, text, integer),
  privado.registrar_comprobacion_riot(uuid),
  privado.leer_verificacion_riot(uuid),
  public.registrar_intento_riot(uuid),
  public.iniciar_verificacion_riot(uuid, text, text, text, text, integer),
  public.registrar_comprobacion_riot(uuid),
  public.leer_verificacion_riot(uuid)
to service_role;
