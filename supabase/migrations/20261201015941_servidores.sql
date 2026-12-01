-- Servidores de LoL (decidido con Carlos, 30 nov 2026): la plataforma es para
-- toda la comunidad; los torneos, por ahora, solo en LAN.
--
-- Una tabla en lugar de repetir la lista en cada CHECK: cuentas de Riot,
-- verificaciones, equipos y scrims apuntan a ella. El host de la API de cada
-- servidor vive en la app (lib/riot/servers.ts), que es quien llama a Riot.
--
-- Supuestos:
-- - Un equipo tiene un servidor; empieza en LAN y lo cambia su propietario o
--   un manager.
-- - Una scrim es del servidor de su anfitrión, y solo la acepta un equipo del
--   mismo servidor: no se puede jugar entre servidores.
-- - A un torneo solo entran cuentas de Riot de su servidor.

create table public.servidores (
  codigo text primary key,
  nombre text not null,
  orden smallint not null,
  constraint servidores_codigo_ck check (codigo ~ '^[A-Z]{2,4}$'),
  constraint servidores_orden_uk unique (orden)
);

insert into public.servidores (codigo, nombre, orden) values
  ('LAN', 'Latinoamérica Norte', 1),
  ('LAS', 'Latinoamérica Sur', 2),
  ('NA', 'Norteamérica', 3),
  ('BR', 'Brasil', 4),
  ('EUW', 'Europa Oeste', 5),
  ('EUNE', 'Europa Nórdica y Este', 6),
  ('TR', 'Turquía', 7),
  ('ME', 'Medio Oriente', 8),
  ('KR', 'Corea', 9),
  ('JP', 'Japón', 10),
  ('OCE', 'Oceanía', 11),
  ('SEA', 'Sudeste Asiático', 12),
  ('TW', 'Taiwán', 13),
  ('VN', 'Vietnam', 14);

alter table public.cuentas_riot
  drop constraint cuentas_riot_region_ck,
  add constraint cuentas_riot_region_fk foreign key (region) references public.servidores (codigo);
alter table privado.verificaciones_riot
  drop constraint verificaciones_riot_region_ck,
  add constraint verificaciones_riot_region_fk foreign key (region) references public.servidores (codigo);
alter table public.equipos
  drop constraint equipos_region_ck,
  add constraint equipos_region_fk foreign key (region) references public.servidores (codigo);
alter table public.scrims
  drop constraint scrims_servidor_ck,
  add constraint scrims_servidor_fk foreign key (servidor) references public.servidores (codigo);
-- torneos_region_ck se queda: solo LAN. La FK documenta que es un servidor.
alter table public.torneos
  add constraint torneos_region_fk foreign key (region) references public.servidores (codigo);

create index cuentas_riot_region_ix on public.cuentas_riot (region);
create index verificaciones_riot_region_ix on privado.verificaciones_riot (region);
create index equipos_region_ix on public.equipos (region);
create index scrims_servidor_ix on public.scrims (servidor);
create index torneos_region_ix on public.torneos (region);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- La versión de inscripciones, más otro_servidor.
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
      when c.region <> t.region then 'otro_servidor'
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
  left join public.cuentas_riot c on c.perfil_id = j.perfil_id
  where t.id = p_torneo_id;
$$;

-- La scrim toma el servidor del anfitrión.
create or replace function privado.publicar_scrim(
  p_equipo_id bigint, p_inicio_en timestamptz, p_formato text,
  p_rango_min_id smallint default null, p_rango_max_id smallint default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_scrim_id bigint;
begin
  if p_inicio_en is null or p_inicio_en <= now() then
    raise exception 'La scrim debe empezar en el futuro';
  end if;

  insert into public.scrims (
    equipo_anfitrion_id, inicio_en, formato, servidor, rango_min_id, rango_max_id, creado_por
  )
  select p_equipo_id, p_inicio_en, p_formato, e.region, p_rango_min_id, p_rango_max_id, v_perfil_id
  from public.equipos e where e.id = p_equipo_id
  returning id into v_scrim_id;
  return v_scrim_id;
end;
$$;

-- Solo un equipo del mismo servidor.
create or replace function privado.aceptar_scrim(p_scrim_id bigint, p_equipo_id bigint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);

  update public.scrims s set estado = 'tomada', equipo_rival_id = p_equipo_id
  from public.equipos e
  where s.id = p_scrim_id and s.estado = 'disponible' and s.inicio_en > now()
    and s.equipo_anfitrion_id <> p_equipo_id
    and e.id = p_equipo_id and e.region = s.servidor;
  if not found then
    perform 1 from public.scrims s
    where s.id = p_scrim_id and s.equipo_anfitrion_id = p_equipo_id;
    if found then
      raise exception 'No puedes aceptar una scrim de tu propio equipo';
    end if;
    perform 1 from public.scrims s
    join public.equipos e on e.id = p_equipo_id
    where s.id = p_scrim_id and e.region <> s.servidor;
    if found then
      raise exception 'La scrim es de otro servidor';
    end if;
    raise exception 'La scrim ya no está disponible';
  end if;
end;
$$;

-- La de datos_equipos, más el servidor; nulo conserva el que tenía.
drop function public.actualizar_datos_equipo(bigint, text, text, jsonb);
drop function privado.actualizar_datos_equipo(bigint, text, text, jsonb);

create function privado.actualizar_datos_equipo(
  p_equipo_id bigint, p_tag text, p_enfoque text, p_redes jsonb, p_region text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_redes) is distinct from 'object' then
    raise exception 'Las redes deben ser un objeto' using errcode = '22023';
  end if;
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);

  update public.equipos e
  set tag = nullif(btrim(p_tag), ''), enfoque = p_enfoque,
      region = coalesce(p_region, e.region)
  where e.id = p_equipo_id;

  delete from public.redes_equipos r where r.equipo_id = p_equipo_id;
  insert into public.redes_equipos (equipo_id, red, usuario)
  select p_equipo_id, e.key, e.value
  from jsonb_each_text(p_redes) e
  where e.value <> '';
end;
$$;

create function public.actualizar_datos_equipo(
  p_equipo_id bigint, p_tag text, p_enfoque text, p_redes jsonb, p_region text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.actualizar_datos_equipo(p_equipo_id, p_tag, p_enfoque, p_redes, p_region); $$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.servidores enable row level security;
create policy servidores_leer on public.servidores
  for select to anon, authenticated using (true);
revoke all on public.servidores from public, anon, authenticated, service_role;
grant select on public.servidores to anon, authenticated, service_role;

revoke execute on function
  privado.actualizar_datos_equipo(bigint, text, text, jsonb, text),
  public.actualizar_datos_equipo(bigint, text, text, jsonb, text)
from public, anon, authenticated, service_role;
grant execute on function
  privado.actualizar_datos_equipo(bigint, text, text, jsonb, text),
  public.actualizar_datos_equipo(bigint, text, text, jsonb, text)
to authenticated;
