-- Varias cuentas de Riot y equipos en varios servidores (decidido con Carlos,
-- 30 nov 2026), y Rusia en la lista.
--
-- - Un jugador vincula una cuenta por servidor (supuesto: no dos del mismo
--   servidor, para que un torneo sepa con cuál entra).
-- - Un equipo juega en uno o más servidores (equipos_servidores). Una scrim
--   es de uno de los servidores del anfitrión y la acepta un equipo que juegue
--   en ese servidor.
-- - En un torneo cada jugador entra con su cuenta del servidor del torneo.

insert into public.servidores (codigo, nombre, orden) values ('RU', 'Rusia', 15);

-- ---------------------------------------------------------------------------
-- Cuentas de Riot: una por servidor
-- ---------------------------------------------------------------------------

drop index public.cuentas_riot_perfil_id_uk;
create unique index cuentas_riot_perfil_region_uk
  on public.cuentas_riot (perfil_id, region) where perfil_id is not null;
create index cuentas_riot_perfil_id_ix on public.cuentas_riot (perfil_id);

-- La versión de notificaciones, revisando solo el servidor que se verifica.
create or replace function privado.iniciar_verificacion_riot(
  p_perfil_id uuid, p_puuid text, p_nombre_juego text, p_etiqueta text,
  p_region text, p_icono_actual integer
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_perfil_activo(p_perfil_id);

  if p_icono_actual is null then
    raise exception 'Falta el ícono actual';
  end if;
  perform 1 from public.cuentas_riot c
  where c.perfil_id = p_perfil_id and c.region = p_region;
  if found then
    raise exception 'Ya tienes una cuenta vinculada en ese servidor; desvincúlala antes';
  end if;
  -- Aviso temprano; lo garantiza vincular_cuenta_riot.
  perform 1 from public.cuentas_riot c
  where c.puuid = p_puuid and c.perfil_id is not null;
  if found then
    raise exception 'Esa cuenta de Riot ya está vinculada a otro perfil';
  end if;

  update privado.verificaciones_riot v
  set puuid = p_puuid, nombre_juego = p_nombre_juego, etiqueta = p_etiqueta,
      region = p_region, comprobaciones = 0, fallida_en = null,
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

-- Suelta una cuenta: primero el UPDATE, que espera a una inscripción en curso
-- y después la ve.
create function privado.soltar_cuenta(p_cuenta_id bigint, p_actor_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_perfil_id uuid;
begin
  update public.cuentas_riot c
  set perfil_id = null, verificada_en = null, metodo_verificacion = null
  where c.id = p_cuenta_id and c.perfil_id is not null
  returning (select o.perfil_id from public.cuentas_riot o where o.id = c.id) into v_perfil_id;
  if privado.tiene_inscripcion_activa(null, p_cuenta_id) then
    raise exception 'La cuenta está inscrita en un torneo que no ha terminado';
  end if;

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes)
  values (p_actor_id, 'desvincular', 'cuentas_riot', p_cuenta_id::text,
    jsonb_build_object('perfil_id', v_perfil_id));
end;
$$;

-- Todas las del perfil, para anonimizarlo. Devuelve si había alguna.
create or replace function privado.soltar_cuenta_riot(p_perfil_id uuid, p_actor_id uuid)
returns boolean
language plpgsql set search_path = '' as $$
declare
  v_cuenta_id bigint;
  v_alguna boolean := false;
begin
  perform privado.limpiar_verificacion_riot(p_perfil_id);
  for v_cuenta_id in
    select c.id from public.cuentas_riot c where c.perfil_id = p_perfil_id order by c.id
  loop
    perform privado.soltar_cuenta(v_cuenta_id, p_actor_id);
    v_alguna := true;
  end loop;
  return v_alguna;
end;
$$;

drop function public.desvincular_cuenta_riot();
drop function privado.desvincular_cuenta_riot();

create function privado.desvincular_cuenta_riot(p_cuenta_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  perform 1 from public.cuentas_riot c
  where c.id = p_cuenta_id and c.perfil_id = v_perfil_id
  for update;
  if not found then
    raise exception 'No tienes esa cuenta de Riot vinculada';
  end if;
  perform privado.soltar_cuenta(p_cuenta_id, v_perfil_id);
end;
$$;

create function public.desvincular_cuenta_riot(p_cuenta_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.desvincular_cuenta_riot(p_cuenta_id); $$;

-- La de servidores: entra con su cuenta del servidor del torneo.
create or replace function privado.candidatos_inscripcion(p_torneo_id bigint, p_equipo_id bigint)
returns table (
  jugador_id uuid, nombre_usuario text, tipo text, rol_juego text,
  cuenta_riot_id bigint, rango_id smallint, rango_actualizado_en timestamptz,
  problema text
)
language sql stable set search_path = '' as $$
  select j.perfil_id, p.nombre_usuario, j.tipo, j.rol_juego, c.id, c.rango_id,
    c.rango_actualizado_en,
    case
      when c.id is null then 'sin_cuenta'
      when exists (
        select 1 from public.inscripciones_jugadores ij
        where ij.torneo_id = t.id and ij.retirado_en is null
          and (ij.jugador_id = j.perfil_id or ij.cuenta_riot_id = c.id)
      ) then 'ya_inscrito'
      when c.rango_id is null and coalesce(t.rango_min_id, t.rango_max_id) is not null
        then 'sin_rango'
      when c.rango_id < t.rango_min_id then 'rango_bajo'
      when c.rango_id > t.rango_max_id then 'rango_alto'
    end
  from public.torneos t
  join public.jugadores_equipos j
    on j.equipo_id = p_equipo_id and j.salida_en is null
    and j.tipo in ('titular', 'suplente')
  join public.perfiles p on p.id = j.perfil_id
  left join public.cuentas_riot c on c.perfil_id = j.perfil_id and c.region = t.region
  where t.id = p_torneo_id;
$$;

-- ---------------------------------------------------------------------------
-- Equipos en varios servidores
-- ---------------------------------------------------------------------------

create table public.equipos_servidores (
  equipo_id bigint not null references public.equipos (id),
  servidor text not null references public.servidores (codigo),
  creado_en timestamptz not null default now(),
  constraint equipos_servidores_pk primary key (equipo_id, servidor)
);
create index equipos_servidores_servidor_ix on public.equipos_servidores (servidor);

insert into public.equipos_servidores (equipo_id, servidor)
select e.id, e.region from public.equipos e;

-- Todo equipo juega en al menos un servidor: al crearse, en LAN. Un trigger y
-- no solo crear_equipo, para que ningún camino deje un equipo sin servidor.
create function privado.servidor_inicial_equipo() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.equipos_servidores (equipo_id, servidor) values (new.id, 'LAN');
  return new;
end;
$$;

create trigger equipos_servidor_inicial after insert on public.equipos
  for each row execute function privado.servidor_inicial_equipo();

-- La vista lleva la columna region; se rehace sin ella.
drop view public.estadisticas_equipos;
alter table public.equipos drop column region;

create view public.estadisticas_equipos with (security_invoker = true) as
with series as (
  select i.equipo_id, count(*) as jugadas, count(*) filter (where p.ganador_id = pe.id) as ganadas
  from public.partidos p
  join public.torneos t on t.id = p.torneo_id and t.estado in ('en_curso', 'finalizado')
  join public.participantes_etapa pe
    on pe.etapa_id = p.etapa_id and pe.id in (p.participante_a_id, p.participante_b_id)
  join public.inscripciones i on i.id = pe.inscripcion_id and i.estado = 'confirmada'
  where p.estado = 'confirmado'
  group by i.equipo_id
),
podios as (
  select i.equipo_id,
    count(*) filter (where i.lugar = 1) as campeonatos,
    count(*) filter (where i.lugar = 2) as subcampeonatos,
    count(*) filter (where i.lugar = 3) as terceros
  from public.inscripciones i
  join public.torneos t on t.id = i.torneo_id and t.estado = 'finalizado'
  where i.estado = 'confirmada' and i.lugar <= 3
  group by i.equipo_id
)
select
  e.id as equipo_id,
  e.nombre,
  e.slug,
  e.logo_ruta,
  e.disuelto_en,
  coalesce(s.jugadas, 0) as jugadas,
  coalesce(s.ganadas, 0) as ganadas,
  coalesce(s.jugadas, 0) - coalesce(s.ganadas, 0) as perdidas,
  -- Nulo sin series: 0 % diría que perdió todas.
  round(100.0 * s.ganadas / nullif(s.jugadas, 0), 1) as porcentaje_victorias,
  coalesce(po.campeonatos, 0) as campeonatos,
  coalesce(po.subcampeonatos, 0) as subcampeonatos,
  coalesce(po.terceros, 0) as terceros,
  coalesce(po.campeonatos + po.subcampeonatos + po.terceros, 0) as podios
from public.equipos e
left join series s on s.equipo_id = e.id
left join podios po on po.equipo_id = e.id
where s.equipo_id is not null or po.equipo_id is not null;

-- La de servidores, con todos sus servidores; nulo conserva los que tenía.
drop function public.actualizar_datos_equipo(bigint, text, text, jsonb, text);
drop function privado.actualizar_datos_equipo(bigint, text, text, jsonb, text);

create function privado.actualizar_datos_equipo(
  p_equipo_id bigint, p_tag text, p_enfoque text, p_redes jsonb,
  p_servidores text[] default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_redes) is distinct from 'object' then
    raise exception 'Las redes deben ser un objeto' using errcode = '22023';
  end if;
  if p_servidores is not null and cardinality(p_servidores) = 0 then
    raise exception 'Elige al menos un servidor';
  end if;
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);

  update public.equipos e
  set tag = nullif(btrim(p_tag), ''), enfoque = p_enfoque
  where e.id = p_equipo_id;

  if p_servidores is not null then
    delete from public.equipos_servidores s where s.equipo_id = p_equipo_id;
    insert into public.equipos_servidores (equipo_id, servidor)
    select distinct p_equipo_id, x from unnest(p_servidores) x;
  end if;

  delete from public.redes_equipos r where r.equipo_id = p_equipo_id;
  insert into public.redes_equipos (equipo_id, red, usuario)
  select p_equipo_id, e.key, e.value
  from jsonb_each_text(p_redes) e
  where e.value <> '';
end;
$$;

create function public.actualizar_datos_equipo(
  p_equipo_id bigint, p_tag text, p_enfoque text, p_redes jsonb,
  p_servidores text[] default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.actualizar_datos_equipo(p_equipo_id, p_tag, p_enfoque, p_redes, p_servidores); $$;

-- La scrim es de uno de los servidores del anfitrión; con uno solo, ese.
drop function public.publicar_scrim(bigint, timestamptz, text, smallint, smallint);
drop function privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint);

create function privado.publicar_scrim(
  p_equipo_id bigint, p_inicio_en timestamptz, p_formato text,
  p_rango_min_id smallint default null, p_rango_max_id smallint default null,
  p_servidor text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_servidores text[];
  v_servidor text;
  v_scrim_id bigint;
begin
  if p_inicio_en is null or p_inicio_en <= now() then
    raise exception 'La scrim debe empezar en el futuro';
  end if;

  select array_agg(s.servidor) into v_servidores
  from public.equipos_servidores s where s.equipo_id = p_equipo_id;
  if p_servidor is null then
    if coalesce(cardinality(v_servidores), 0) <> 1 then
      raise exception 'Elige el servidor de la scrim';
    end if;
    v_servidor := v_servidores[1];
  elsif p_servidor = any (v_servidores) then
    v_servidor := p_servidor;
  else
    raise exception 'Tu equipo no juega en ese servidor';
  end if;

  insert into public.scrims (
    equipo_anfitrion_id, inicio_en, formato, servidor, rango_min_id, rango_max_id, creado_por
  ) values (
    p_equipo_id, p_inicio_en, p_formato, v_servidor, p_rango_min_id, p_rango_max_id, v_perfil_id
  )
  returning id into v_scrim_id;
  return v_scrim_id;
end;
$$;

create function public.publicar_scrim(
  p_equipo_id bigint, p_inicio_en timestamptz, p_formato text,
  p_rango_min_id smallint default null, p_rango_max_id smallint default null,
  p_servidor text default null
) returns bigint
language sql security invoker set search_path = ''
as $$
  select privado.publicar_scrim(
    p_equipo_id, p_inicio_en, p_formato, p_rango_min_id, p_rango_max_id, p_servidor);
$$;

-- Solo un equipo que juegue en el servidor de la scrim.
create or replace function privado.aceptar_scrim(p_scrim_id bigint, p_equipo_id bigint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);

  update public.scrims s set estado = 'tomada', equipo_rival_id = p_equipo_id
  where s.id = p_scrim_id and s.estado = 'disponible' and s.inicio_en > now()
    and s.equipo_anfitrion_id <> p_equipo_id
    and exists (
      select 1 from public.equipos_servidores es
      where es.equipo_id = p_equipo_id and es.servidor = s.servidor
    );
  if not found then
    perform 1 from public.scrims s
    where s.id = p_scrim_id and s.equipo_anfitrion_id = p_equipo_id;
    if found then
      raise exception 'No puedes aceptar una scrim de tu propio equipo';
    end if;
    perform 1 from public.scrims s
    where s.id = p_scrim_id and not exists (
      select 1 from public.equipos_servidores es
      where es.equipo_id = p_equipo_id and es.servidor = s.servidor
    );
    if found then
      raise exception 'Tu equipo no juega en el servidor de la scrim';
    end if;
    raise exception 'La scrim ya no está disponible';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.equipos_servidores enable row level security;
create policy equipos_servidores_leer on public.equipos_servidores
  for select to anon, authenticated using (true);
revoke all on public.equipos_servidores from public, anon, authenticated, service_role;
grant select on public.equipos_servidores to anon, authenticated, service_role;

revoke all on public.estadisticas_equipos from public, anon, authenticated, service_role;
grant select on public.estadisticas_equipos to anon, authenticated, service_role;

revoke execute on function
  privado.soltar_cuenta(bigint, uuid),
  privado.servidor_inicial_equipo(),
  privado.desvincular_cuenta_riot(bigint),
  public.desvincular_cuenta_riot(bigint),
  privado.actualizar_datos_equipo(bigint, text, text, jsonb, text[]),
  public.actualizar_datos_equipo(bigint, text, text, jsonb, text[]),
  privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text),
  public.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.desvincular_cuenta_riot(bigint),
  public.desvincular_cuenta_riot(bigint),
  privado.actualizar_datos_equipo(bigint, text, text, jsonb, text[]),
  public.actualizar_datos_equipo(bigint, text, text, jsonb, text[]),
  privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text),
  public.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text)
to authenticated;
