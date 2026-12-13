-- Cuidar la clave personal de Riot (#79; decidido con Carlos, 12 dic 2026).
--
-- - «Actualizar rango»: el turno de cada cuenta (una vez cada 10 minutos) se
--   aparta en la base con un solo UPDATE … WHERE antes de llamar a Riot. Dos
--   clics a la vez ya no consultan dos veces: el segundo no encuentra la fila.
--   Si Riot falla, el servidor devuelve el turno.
-- - Además, un cupo para todo el sitio, porque el sitio corre en varias
--   instancias y un contador en memoria no sirve. Supuesto: 10 actualizaciones
--   cada 2 minutos. Cada una hace unas 7 consultas (rango, lista de partidas y
--   5 partidas): 70 de las 100 que da la clave cada 2 minutos; el resto queda
--   para vincular cuentas.
-- - Duo: retirarse y volver a postular el mismo día no vuelve a avisar.

-- El último turno apartado. Aparte de rango_actualizado_en, que se ve en el
-- ladder: un turno en curso o devuelto no cambia la fecha que ven los demás.
-- Sin GRANT a anon ni authenticated: cuentas_riot se concede por columna.
alter table public.cuentas_riot add column rango_pedido_en timestamptz;

-- Un contador por motivo, con su ventana. Una fila que se bloquea al contar.
create table privado.cupos_riot (
  motivo text primary key,
  ventana_inicio timestamptz not null default now(),
  usadas smallint not null default 0,
  constraint cupos_riot_motivo_ck check (motivo in ('actualizar_rango')),
  constraint cupos_riot_usadas_ck check (usadas >= 0)
);

insert into privado.cupos_riot (motivo) values ('actualizar_rango');

-- Aparta el turno de la cuenta y un lugar en el cupo del sitio; devuelve lo que
-- el servidor necesita para consultar a Riot. Si algo falla, no se aparta nada.
create function privado.apartar_actualizacion_rango(p_perfil_id uuid, p_cuenta_id bigint)
returns table (puuid text, region text, pedido_en timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  c_espera constant interval := interval '10 minutes';
  c_ventana constant interval := interval '2 minutes';
  c_cupo constant smallint := 10;
  v_cupo privado.cupos_riot;
begin
  perform privado.exigir_perfil_activo(p_perfil_id);

  -- Un solo UPDATE: de dos peticiones a la vez, solo una encuentra la fila.
  -- Recién vinculada cuenta como actualizada.
  return query
  with turno as (
    update public.cuentas_riot c set rango_pedido_en = now()
    where c.id = p_cuenta_id and c.perfil_id = p_perfil_id
      and coalesce(greatest(c.rango_pedido_en, c.rango_actualizado_en), '-infinity')
        <= now() - c_espera
    returning c.puuid, c.region, c.rango_pedido_en
  )
  select * from turno;
  if not found then
    perform 1 from public.cuentas_riot c
    where c.id = p_cuenta_id and c.perfil_id = p_perfil_id;
    if not found then
      raise exception 'La cuenta no es válida';
    end if;
    raise exception 'Ya se actualizó hace poco. Puedes volver a pedirlo cada % minutos',
      extract(epoch from c_espera)::int / 60;
  end if;

  select * into strict v_cupo from privado.cupos_riot q
  where q.motivo = 'actualizar_rango'
  for update;
  if v_cupo.ventana_inicio <= now() - c_ventana then
    update privado.cupos_riot q set ventana_inicio = now(), usadas = 1
    where q.motivo = v_cupo.motivo;
  elsif v_cupo.usadas >= c_cupo then
    -- La excepción deshace también el turno de la cuenta.
    raise exception 'Muchos jugadores están actualizando su rango. Inténtalo en % minutos',
      extract(epoch from c_ventana)::int / 60;
  else
    update privado.cupos_riot q set usadas = q.usadas + 1
    where q.motivo = v_cupo.motivo;
  end if;
end;
$$;

-- Riot falló: la cuenta puede volver a pedirlo. Solo si el turno sigue siendo
-- ese; el lugar en el cupo no se devuelve, porque Riot ya recibió consultas.
create function privado.devolver_actualizacion_rango(p_cuenta_id bigint, p_pedido_en timestamptz)
returns void
language sql security definer set search_path = '' as $$
  update public.cuentas_riot c set rango_pedido_en = null
  where c.id = p_cuenta_id and c.rango_pedido_en = p_pedido_en;
$$;

create function public.apartar_actualizacion_rango(p_perfil_id uuid, p_cuenta_id bigint)
returns table (puuid text, region text, pedido_en timestamptz)
language sql security invoker set search_path = ''
as $$ select * from privado.apartar_actualizacion_rango(p_perfil_id, p_cuenta_id); $$;

create function public.devolver_actualizacion_rango(p_cuenta_id bigint, p_pedido_en timestamptz)
returns void
language sql security invoker set search_path = ''
as $$ select privado.devolver_actualizacion_rango(p_cuenta_id, p_pedido_en); $$;

-- ---------------------------------------------------------------------------
-- Duo: un aviso por postulación y día, en la zona del sitio.
-- ---------------------------------------------------------------------------

create or replace function privado.postular_duo(p_anuncio_id bigint, p_nota text default null)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_anuncio public.anuncios_duo;
  v_postulacion public.postulaciones_duo;
begin
  select * into v_anuncio from public.anuncios_duo a
  where a.id = p_anuncio_id and a.retirado_en is null and a.vence_en > now()
  for share;
  if not found then
    raise exception 'El anuncio ya no está disponible';
  end if;
  if v_anuncio.perfil_id = v_perfil_id then
    raise exception 'No puedes postularte a tu anuncio';
  end if;

  select * into v_postulacion from public.postulaciones_duo p
  where p.anuncio_id = p_anuncio_id and p.perfil_id = v_perfil_id
  for update;
  if not found then
    insert into public.postulaciones_duo (anuncio_id, perfil_id, nota)
    values (p_anuncio_id, v_perfil_id, nullif(btrim(p_nota), ''))
    returning * into v_postulacion;
  elsif v_postulacion.estado in ('pendiente', 'retirada') then
    update public.postulaciones_duo p
    set nota = nullif(btrim(p_nota), ''), estado = 'pendiente'
    where p.id = v_postulacion.id;
    -- Editar la nota no vuelve a avisar.
    if v_postulacion.estado = 'pendiente' then
      return v_postulacion.id;
    end if;
    -- Retirarse y volver el mismo día, tampoco. La fila de la postulación ya
    -- está bloqueada: dos peticiones a la vez no avisan dos veces.
    perform 1 from public.notificaciones n
    where n.postulacion_duo_id = v_postulacion.id and n.tipo = 'duo_postulacion'
      and (n.creado_en at time zone 'America/Mexico_City')::date
        = (now() at time zone 'America/Mexico_City')::date;
    if found then
      return v_postulacion.id;
    end if;
  else
    raise exception 'La postulación ya no está pendiente';
  end if;

  perform privado.exigir_perfil_activo(v_anuncio.perfil_id);
  insert into public.notificaciones (perfil_id, tipo, postulacion_duo_id)
  values (v_anuncio.perfil_id, 'duo_postulacion', v_postulacion.id);
  return v_postulacion.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos (D13). create or replace conserva los de postular_duo.
-- ---------------------------------------------------------------------------

-- RLS sin políticas: solo las funciones security definer la tocan.
alter table privado.cupos_riot enable row level security;
revoke all on privado.cupos_riot from public, anon, authenticated, service_role;

revoke execute on function
  privado.apartar_actualizacion_rango(uuid, bigint),
  public.apartar_actualizacion_rango(uuid, bigint),
  privado.devolver_actualizacion_rango(bigint, timestamptz),
  public.devolver_actualizacion_rango(bigint, timestamptz)
from public, anon, authenticated, service_role;

grant execute on function
  privado.apartar_actualizacion_rango(uuid, bigint),
  public.apartar_actualizacion_rango(uuid, bigint),
  privado.devolver_actualizacion_rango(bigint, timestamptz),
  public.devolver_actualizacion_rango(bigint, timestamptz)
to service_role;
