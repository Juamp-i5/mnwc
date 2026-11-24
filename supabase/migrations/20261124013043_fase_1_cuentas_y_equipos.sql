-- Fase 1: perfiles, roles de plataforma, cuentas de Riot, equipos y roster.
-- El porqué de cada decisión está en docs/modelo-base-datos.md.

-- ---------------------------------------------------------------------------
-- Schema interno: no se expone en la API (D10)
-- ---------------------------------------------------------------------------

create schema privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

-- La FK no lleva cascada a propósito: una cuenta con perfil se anonimiza (D11).
create table public.perfiles (
  id uuid primary key references auth.users (id),
  nombre_usuario text not null,
  anonimizado_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint perfiles_nombre_usuario_ck
    check (nombre_usuario ~ '^[A-Za-z0-9_.-]{3,30}$')
);
create unique index perfiles_nombre_usuario_uk
  on public.perfiles (lower(nombre_usuario));

create table privado.roles_plataforma (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.perfiles (id),
  rol text not null,
  -- Nulo solo para el primer admin, que se crea a mano por SQL.
  creado_por uuid references public.perfiles (id),
  creado_en timestamptz not null default now(),
  revocado_por uuid references public.perfiles (id),
  revocado_en timestamptz,
  constraint roles_plataforma_rol_ck check (rol in ('admin')),
  constraint roles_plataforma_revocado_ck
    check (revocado_por is null or revocado_en is not null)
);
create unique index roles_plataforma_vigente_uk
  on privado.roles_plataforma (perfil_id, rol) where revocado_en is null;
create index roles_plataforma_perfil_id_ix on privado.roles_plataforma (perfil_id);
create index roles_plataforma_creado_por_ix on privado.roles_plataforma (creado_por);
create index roles_plataforma_revocado_por_ix on privado.roles_plataforma (revocado_por);

-- Solo se inserta. actor_id nulo = sistema.
create table privado.auditoria (
  id bigint generated always as identity primary key,
  actor_id uuid references public.perfiles (id),
  accion text not null,
  tabla text not null,
  registro_id text not null,
  antes jsonb,
  despues jsonb,
  motivo text,
  creado_en timestamptz not null default now()
);
create index auditoria_actor_id_ix on privado.auditoria (actor_id);
create index auditoria_registro_ix on privado.auditoria (tabla, registro_id);

create table public.rangos (
  id smallint primary key,
  liga text not null,
  division text,
  constraint rangos_liga_division_uk unique nulls not distinct (liga, division),
  constraint rangos_division_ck check (division in ('IV', 'III', 'II', 'I'))
);

insert into public.rangos (id, liga, division)
select
  (row_number() over (order by l.orden, d.orden))::smallint, l.liga, d.division
from unnest(array['Hierro', 'Bronce', 'Plata', 'Oro', 'Platino', 'Esmeralda', 'Diamante'])
  with ordinality as l (liga, orden)
cross join unnest(array['IV', 'III', 'II', 'I'])
  with ordinality as d (division, orden);
insert into public.rangos (id, liga)
values (29, 'Maestro'), (30, 'Gran Maestro'), (31, 'Challenger');

-- Solo se guardan vínculos verificados: como puuid es único, un vínculo sin
-- verificar le bloquearía la cuenta a su dueño real.
create table public.cuentas_riot (
  id bigint generated always as identity primary key,
  perfil_id uuid references public.perfiles (id),
  puuid text not null,
  nombre_juego text not null,
  etiqueta text not null,
  region text not null,
  rango_id smallint references public.rangos (id),
  rango_actualizado_en timestamptz,
  verificada_en timestamptz,
  metodo_verificacion text,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint cuentas_riot_puuid_uk unique (puuid),
  constraint cuentas_riot_puuid_ck check (char_length(puuid) between 1 and 100),
  constraint cuentas_riot_nombre_juego_ck check (char_length(nombre_juego) between 1 and 16),
  constraint cuentas_riot_etiqueta_ck check (char_length(etiqueta) between 1 and 5),
  constraint cuentas_riot_region_ck check (region in ('LAN')),
  constraint cuentas_riot_metodo_ck check (metodo_verificacion in ('icono', 'rso')),
  constraint cuentas_riot_verificada_ck check (
    (perfil_id is null) = (verificada_en is null)
    and (perfil_id is null) = (metodo_verificacion is null)
  )
);
create unique index cuentas_riot_perfil_id_uk
  on public.cuentas_riot (perfil_id) where perfil_id is not null;
create index cuentas_riot_rango_id_ix on public.cuentas_riot (rango_id);
create index cuentas_riot_creado_por_ix on public.cuentas_riot (creado_por);

create table public.equipos (
  id bigint generated always as identity primary key,
  nombre text not null,
  slug text not null,
  region text not null default 'LAN',
  logo_ruta text,
  disuelto_en timestamptz,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint equipos_nombre_ck
    check (char_length(nombre) between 3 and 40 and nombre = btrim(nombre)),
  constraint equipos_slug_uk unique (slug),
  constraint equipos_slug_ck
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 50),
  constraint equipos_region_ck check (region in ('LAN')),
  -- Ruta <id del equipo>/<uuid>.<ext>: nunca una URL ni la carpeta de otro.
  constraint equipos_logo_ruta_ck check (
    logo_ruta ~ ('^' || id::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$')
  )
);
create unique index equipos_nombre_uk
  on public.equipos (lower(nombre)) where disuelto_en is null;
create index equipos_creado_por_ix on public.equipos (creado_por);

-- Cada cambio cierra una fila y abre otra (D3).
create table public.jugadores_equipos (
  id bigint generated always as identity primary key,
  equipo_id bigint not null references public.equipos (id),
  perfil_id uuid not null references public.perfiles (id),
  tipo text not null,
  rol_juego text,
  es_capitan boolean not null default false,
  creado_por uuid not null references public.perfiles (id),
  -- clock_timestamp(): now() es el inicio de la transacción y, tras esperar un
  -- bloqueo, quedaría antes de los cambios que ocurrieron mientras tanto.
  creado_en timestamptz not null default clock_timestamp(),
  salida_por uuid references public.perfiles (id),
  salida_en timestamptz,
  constraint jugadores_equipos_tipo_ck check (tipo in ('titular', 'suplente', 'staff')),
  constraint jugadores_equipos_rol_juego_ck
    check (rol_juego in ('top', 'jungla', 'mid', 'adc', 'support', 'coach', 'fill')),
  constraint jugadores_equipos_rol_obligatorio_ck
    check (tipo = 'staff' or rol_juego is not null),
  constraint jugadores_equipos_salida_ck check (
    salida_en >= creado_en and (salida_por is null) = (salida_en is null)
  )
);
create unique index jugadores_equipos_miembro_uk
  on public.jugadores_equipos (equipo_id, perfil_id) where salida_en is null;
create unique index jugadores_equipos_capitan_uk
  on public.jugadores_equipos (equipo_id) where es_capitan and salida_en is null;
create index jugadores_equipos_equipo_id_ix on public.jugadores_equipos (equipo_id);
create index jugadores_equipos_perfil_id_ix on public.jugadores_equipos (perfil_id);
create index jugadores_equipos_creado_por_ix on public.jugadores_equipos (creado_por);
create index jugadores_equipos_salida_por_ix on public.jugadores_equipos (salida_por);

create table public.invitaciones_equipos (
  id bigint generated always as identity primary key,
  equipo_id bigint not null references public.equipos (id),
  perfil_id uuid not null references public.perfiles (id),
  tipo text not null,
  rol_juego text,
  estado text not null default 'pendiente',
  respondida_en timestamptz,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  constraint invitaciones_equipos_tipo_ck check (tipo in ('titular', 'suplente', 'staff')),
  constraint invitaciones_equipos_rol_juego_ck
    check (rol_juego in ('top', 'jungla', 'mid', 'adc', 'support', 'coach', 'fill')),
  constraint invitaciones_equipos_rol_obligatorio_ck
    check (tipo = 'staff' or rol_juego is not null),
  constraint invitaciones_equipos_estado_ck
    check (estado in ('pendiente', 'aceptada', 'rechazada', 'cancelada')),
  constraint invitaciones_equipos_respondida_ck
    check ((estado = 'pendiente') = (respondida_en is null))
);
create unique index invitaciones_equipos_pendiente_uk
  on public.invitaciones_equipos (equipo_id, perfil_id) where estado = 'pendiente';
create index invitaciones_equipos_equipo_id_ix on public.invitaciones_equipos (equipo_id);
create index invitaciones_equipos_perfil_id_ix on public.invitaciones_equipos (perfil_id);
create index invitaciones_equipos_creado_por_ix on public.invitaciones_equipos (creado_por);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create function privado.fijar_actualizado_en() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

create trigger perfiles_actualizado_en before update on public.perfiles
  for each row execute function privado.fijar_actualizado_en();
create trigger cuentas_riot_actualizado_en before update on public.cuentas_riot
  for each row execute function privado.fijar_actualizado_en();
create trigger equipos_actualizado_en before update on public.equipos
  for each row execute function privado.fijar_actualizado_en();

create function privado.impedir_cambios() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'El historial no se modifica ni se borra';
end;
$$;

create trigger auditoria_solo_insertar
  before update or delete or truncate on privado.auditoria
  for each statement execute function privado.impedir_cambios();

-- ---------------------------------------------------------------------------
-- Funciones para políticas: sin parámetros y solo sobre auth.uid()
-- ---------------------------------------------------------------------------

create function privado.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from privado.roles_plataforma r
    join public.perfiles p on p.id = r.perfil_id
    where r.perfil_id = (select auth.uid())
      and r.rol = 'admin'
      and r.revocado_en is null
      and p.anonimizado_en is null
  );
$$;

create function privado.equipos_que_capitaneo() returns setof bigint
language sql stable security definer set search_path = '' as $$
  select j.equipo_id
  from public.jugadores_equipos j
  join public.equipos e on e.id = j.equipo_id
  join public.perfiles p on p.id = j.perfil_id
  where j.perfil_id = (select auth.uid())
    and j.es_capitan
    and j.salida_en is null
    and e.disuelto_en is null
    and p.anonimizado_en is null;
$$;

-- ---------------------------------------------------------------------------
-- Auxiliares internas: nadie recibe EXECUTE.
-- Orden de bloqueo: perfil propio -> equipo -> invitación.
-- ---------------------------------------------------------------------------

-- Un token sigue siendo válido un rato después de anonimizar la cuenta.
-- FOR SHARE espera a una anonimización en curso.
create function privado.exigir_perfil() returns uuid
language plpgsql set search_path = '' as $$
declare
  v_perfil_id uuid;
begin
  select p.id into v_perfil_id
  from public.perfiles p
  where p.id = (select auth.uid()) and p.anonimizado_en is null
  for share;

  if v_perfil_id is null then
    raise exception 'Necesitas una sesión con perfil' using errcode = '42501';
  end if;
  return v_perfil_id;
end;
$$;

create function privado.bloquear_equipo(p_equipo_id bigint) returns void
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.equipos e
  where e.id = p_equipo_id and e.disuelto_en is null
  for update;
  if not found then
    raise exception 'El equipo no existe o está disuelto';
  end if;
end;
$$;

-- Bloquea el equipo y después revisa la capitanía, para no leer un dato viejo.
create function privado.bloquear_equipo_como_capitan(p_equipo_id bigint) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  perform privado.bloquear_equipo(p_equipo_id);
  perform 1 from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.perfil_id = v_perfil_id
    and j.es_capitan and j.salida_en is null;
  if not found then
    raise exception 'Solo el capitán puede hacer esto' using errcode = '42501';
  end if;
  return v_perfil_id;
end;
$$;

-- Requiere el equipo bloqueado: un CHECK no puede contar filas.
create function privado.abrir_membresia(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text,
  p_es_capitan boolean, p_creado_por uuid
) returns void
language plpgsql set search_path = '' as $$
begin
  if p_tipo in ('titular', 'suplente') and (
    select count(*) from public.jugadores_equipos j
    where j.equipo_id = p_equipo_id and j.tipo = p_tipo and j.salida_en is null
  ) >= 5 then
    raise exception 'El equipo ya tiene 5 jugadores de tipo %', p_tipo;
  end if;

  insert into public.jugadores_equipos
    (equipo_id, perfil_id, tipo, rol_juego, es_capitan, creado_por)
  values
    (p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, p_es_capitan, p_creado_por);
end;
$$;

create function privado.cerrar_membresia(
  p_equipo_id bigint, p_perfil_id uuid, p_salida_por uuid
) returns public.jugadores_equipos
language plpgsql set search_path = '' as $$
declare
  v_fila public.jugadores_equipos;
begin
  update public.jugadores_equipos j
  set salida_en = clock_timestamp(), salida_por = p_salida_por
  where j.equipo_id = p_equipo_id and j.perfil_id = p_perfil_id
    and j.salida_en is null
  returning j.* into v_fila;

  if not found then
    raise exception 'El jugador no está en el equipo';
  end if;
  return v_fila;
end;
$$;

-- ---------------------------------------------------------------------------
-- Operaciones de equipos
-- ---------------------------------------------------------------------------

create function privado.crear_equipo(
  p_nombre text, p_slug text, p_tipo text, p_rol_juego text
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_equipo_id bigint;
begin
  insert into public.equipos (nombre, slug, creado_por)
  values (btrim(p_nombre), p_slug, v_perfil_id)
  returning id into v_equipo_id;

  perform privado.abrir_membresia(
    v_equipo_id, v_perfil_id, p_tipo, p_rol_juego, true, v_perfil_id);
  return v_equipo_id;
end;
$$;

create function privado.invitar_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_invitacion_id bigint;
begin
  perform 1 from public.perfiles p
  where p.id = p_perfil_id and p.anonimizado_en is null;
  if not found then
    raise exception 'El jugador no existe';
  end if;

  perform 1 from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.perfil_id = p_perfil_id and j.salida_en is null;
  if found then
    raise exception 'El jugador ya está en el equipo';
  end if;

  insert into public.invitaciones_equipos
    (equipo_id, perfil_id, tipo, rol_juego, creado_por)
  values (p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, v_capitan_id)
  returning id into v_invitacion_id;
  return v_invitacion_id;
end;
$$;

create function privado.responder_invitacion(p_invitacion_id bigint, p_aceptar boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_invitacion public.invitaciones_equipos;
begin
  if p_aceptar is null then
    raise exception 'Indica si aceptas la invitación';
  end if;

  select i.* into v_invitacion from public.invitaciones_equipos i
  where i.id = p_invitacion_id and i.perfil_id = v_perfil_id;
  if not found then
    raise exception 'La invitación no existe';
  end if;

  -- Siempre equipo antes que invitación; el UPDATE relee el estado ya bloqueado.
  perform privado.bloquear_equipo(v_invitacion.equipo_id);
  update public.invitaciones_equipos i
  set estado = case when p_aceptar then 'aceptada' else 'rechazada' end,
      respondida_en = now()
  where i.id = p_invitacion_id and i.estado = 'pendiente';
  if not found then
    raise exception 'La invitación ya no está pendiente';
  end if;

  if p_aceptar then
    perform privado.abrir_membresia(
      v_invitacion.equipo_id, v_perfil_id, v_invitacion.tipo,
      v_invitacion.rol_juego, false, v_perfil_id);
  end if;
end;
$$;

create function privado.cancelar_invitacion(p_invitacion_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_equipo_id bigint;
begin
  select i.equipo_id into v_equipo_id from public.invitaciones_equipos i
  where i.id = p_invitacion_id
    and i.equipo_id in (select privado.equipos_que_capitaneo());
  if not found then
    raise exception 'La invitación no existe';
  end if;

  perform privado.bloquear_equipo_como_capitan(v_equipo_id);
  update public.invitaciones_equipos i
  set estado = 'cancelada', respondida_en = now()
  where i.id = p_invitacion_id and i.estado = 'pendiente';
  if not found then
    raise exception 'La invitación ya no está pendiente';
  end if;
end;
$$;

create function privado.cambiar_rol_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_anterior public.jugadores_equipos;
begin
  v_anterior := privado.cerrar_membresia(p_equipo_id, p_perfil_id, v_capitan_id);
  perform privado.abrir_membresia(
    p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, v_anterior.es_capitan, v_capitan_id);
end;
$$;

create function privado.retirar_jugador(p_equipo_id bigint, p_perfil_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
begin
  if p_perfil_id = v_capitan_id then
    raise exception 'Transfiere la capitanía antes de salir';
  end if;
  perform privado.cerrar_membresia(p_equipo_id, p_perfil_id, v_capitan_id);
end;
$$;

create function privado.salir_equipo(p_equipo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_fila public.jugadores_equipos;
begin
  perform privado.bloquear_equipo(p_equipo_id);
  v_fila := privado.cerrar_membresia(p_equipo_id, v_perfil_id, v_perfil_id);
  if v_fila.es_capitan then
    raise exception 'Transfiere la capitanía antes de salir';
  end if;
end;
$$;

create function privado.transferir_capitania(p_equipo_id bigint, p_perfil_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_actual public.jugadores_equipos;
  v_nuevo public.jugadores_equipos;
begin
  if p_perfil_id = v_capitan_id then
    raise exception 'Ya eres el capitán';
  end if;
  v_actual := privado.cerrar_membresia(p_equipo_id, v_capitan_id, v_capitan_id);
  v_nuevo := privado.cerrar_membresia(p_equipo_id, p_perfil_id, v_capitan_id);
  perform privado.abrir_membresia(
    p_equipo_id, v_capitan_id, v_actual.tipo, v_actual.rol_juego, false, v_capitan_id);
  perform privado.abrir_membresia(
    p_equipo_id, p_perfil_id, v_nuevo.tipo, v_nuevo.rol_juego, true, v_capitan_id);
end;
$$;

create function privado.disolver_equipo(p_equipo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
begin
  update public.invitaciones_equipos i
  set estado = 'cancelada', respondida_en = now()
  where i.equipo_id = p_equipo_id and i.estado = 'pendiente';

  update public.jugadores_equipos j
  set salida_en = clock_timestamp(), salida_por = v_capitan_id
  where j.equipo_id = p_equipo_id and j.salida_en is null;

  update public.equipos e set disuelto_en = now() where e.id = p_equipo_id;
end;
$$;

-- p_logo_ruta nulo quita el logo. El CHECK de la tabla valida la carpeta.
create function privado.actualizar_logo_equipo(p_equipo_id bigint, p_logo_ruta text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);
  if p_logo_ruta is not null then
    perform 1 from storage.objects o
    where o.bucket_id = 'logos' and o.name = p_logo_ruta;
    if not found then
      raise exception 'El archivo del logo no existe';
    end if;
  end if;
  update public.equipos e set logo_ruta = p_logo_ruta where e.id = p_equipo_id;
end;
$$;

create function privado.quitar_logo_equipo(p_equipo_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_perfil();
  v_logo_ruta text;
begin
  if not privado.es_admin() then
    raise exception 'Solo un admin puede hacer esto' using errcode = '42501';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;

  perform privado.bloquear_equipo(p_equipo_id);
  select e.logo_ruta into v_logo_ruta from public.equipos e where e.id = p_equipo_id;
  if v_logo_ruta is null then
    raise exception 'El equipo no tiene logo';
  end if;

  update public.equipos e set logo_ruta = null where e.id = p_equipo_id;
  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, motivo)
  values (v_admin_id, 'quitar_logo', 'equipos', p_equipo_id::text,
    jsonb_build_object('logo_ruta', v_logo_ruta), btrim(p_motivo));
end;
$$;

-- ---------------------------------------------------------------------------
-- Cuentas de Riot y anonimización
-- ---------------------------------------------------------------------------

-- Solo service_role: el servidor ya comprobó la cuenta con la API de Riot.
-- Si la cuenta ya es del mismo perfil, actualiza sus datos.
create function privado.vincular_cuenta_riot(
  p_perfil_id uuid, p_puuid text, p_nombre_juego text, p_etiqueta text,
  p_region text, p_rango_id smallint, p_metodo text
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_cuenta_id bigint;
  v_anterior uuid;
begin
  perform 1 from public.perfiles p
  where p.id = p_perfil_id and p.anonimizado_en is null
  for share;
  if not found then
    raise exception 'El perfil no existe';
  end if;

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

  if v_anterior is distinct from p_perfil_id then
    insert into privado.auditoria (actor_id, accion, tabla, registro_id, despues)
    values (p_perfil_id, 'vincular', 'cuentas_riot', v_cuenta_id::text,
      jsonb_build_object('perfil_id', p_perfil_id, 'metodo', p_metodo));
  end if;
  return v_cuenta_id;
end;
$$;

-- Auxiliar interna. La fase 2 la impedirá con una inscripción activa.
create function privado.soltar_cuenta_riot(p_perfil_id uuid, p_actor_id uuid)
returns boolean
language plpgsql set search_path = '' as $$
declare
  v_cuenta_id bigint;
begin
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

create function privado.desvincular_cuenta_riot() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  if not privado.soltar_cuenta_riot(v_perfil_id, v_perfil_id) then
    raise exception 'No tienes una cuenta de Riot vinculada';
  end if;
end;
$$;

-- Solo service_role: el servidor hace después la baja lógica en Supabase Auth.
create function privado.anonimizar_perfil(p_perfil_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_equipo_id bigint;
begin
  -- Bloquea el perfil primero: nadie puede unirlo a un equipo mientras tanto.
  perform 1 from public.perfiles p
  where p.id = p_perfil_id and p.anonimizado_en is null
  for no key update;
  if not found then
    raise exception 'El perfil no existe o ya está anonimizado';
  end if;

  for v_equipo_id in
    select j.equipo_id from public.jugadores_equipos j
    where j.perfil_id = p_perfil_id and j.salida_en is null
    order by j.equipo_id
  loop
    perform privado.bloquear_equipo(v_equipo_id);
    perform 1 from public.jugadores_equipos j
    where j.equipo_id = v_equipo_id and j.perfil_id = p_perfil_id
      and j.es_capitan and j.salida_en is null;
    if found then
      raise exception 'Transfiere la capitanía o disuelve tus equipos antes';
    end if;
    update public.jugadores_equipos j
    set salida_en = clock_timestamp(), salida_por = p_perfil_id
    where j.equipo_id = v_equipo_id and j.perfil_id = p_perfil_id
      and j.salida_en is null;
  end loop;

  update public.invitaciones_equipos i
  set estado = 'cancelada', respondida_en = now()
  where i.perfil_id = p_perfil_id and i.estado = 'pendiente';

  update public.perfiles p
  set nombre_usuario = 'eliminado_' || substr(md5(gen_random_uuid()::text), 1, 12),
      anonimizado_en = now()
  where p.id = p_perfil_id;

  perform privado.soltar_cuenta_riot(p_perfil_id, null);

  update privado.roles_plataforma r
  set revocado_en = now()
  where r.perfil_id = p_perfil_id and r.revocado_en is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

create function public.crear_equipo(
  p_nombre text, p_slug text, p_tipo text, p_rol_juego text default null
) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.crear_equipo(p_nombre, p_slug, p_tipo, p_rol_juego); $$;

create function public.invitar_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text default null
) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.invitar_jugador(p_equipo_id, p_perfil_id, p_tipo, p_rol_juego); $$;

create function public.responder_invitacion(p_invitacion_id bigint, p_aceptar boolean)
returns void
language sql security invoker set search_path = ''
as $$ select privado.responder_invitacion(p_invitacion_id, p_aceptar); $$;

create function public.cancelar_invitacion(p_invitacion_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.cancelar_invitacion(p_invitacion_id); $$;

create function public.cambiar_rol_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.cambiar_rol_jugador(p_equipo_id, p_perfil_id, p_tipo, p_rol_juego); $$;

create function public.retirar_jugador(p_equipo_id bigint, p_perfil_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select privado.retirar_jugador(p_equipo_id, p_perfil_id); $$;

create function public.salir_equipo(p_equipo_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.salir_equipo(p_equipo_id); $$;

create function public.transferir_capitania(p_equipo_id bigint, p_perfil_id uuid)
returns void
language sql security invoker set search_path = ''
as $$ select privado.transferir_capitania(p_equipo_id, p_perfil_id); $$;

create function public.disolver_equipo(p_equipo_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.disolver_equipo(p_equipo_id); $$;

create function public.actualizar_logo_equipo(
  p_equipo_id bigint, p_logo_ruta text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.actualizar_logo_equipo(p_equipo_id, p_logo_ruta); $$;

create function public.quitar_logo_equipo(p_equipo_id bigint, p_motivo text) returns void
language sql security invoker set search_path = ''
as $$ select privado.quitar_logo_equipo(p_equipo_id, p_motivo); $$;

create function public.desvincular_cuenta_riot() returns void
language sql security invoker set search_path = ''
as $$ select privado.desvincular_cuenta_riot(); $$;

create function public.vincular_cuenta_riot(
  p_perfil_id uuid, p_puuid text, p_nombre_juego text, p_etiqueta text,
  p_region text, p_metodo text, p_rango_id smallint default null
) returns bigint
language sql security invoker set search_path = ''
as $$
  select privado.vincular_cuenta_riot(
    p_perfil_id, p_puuid, p_nombre_juego, p_etiqueta, p_region, p_rango_id, p_metodo);
$$;

create function public.anonimizar_perfil(p_perfil_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select privado.anonimizar_perfil(p_perfil_id); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13). Primero se quita todo; luego se concede lo mínimo.
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema privado
  from public, anon, authenticated, service_role;
revoke all on all tables in schema privado
  from public, anon, authenticated, service_role;

revoke all on
  public.perfiles, public.rangos, public.cuentas_riot, public.equipos,
  public.jugadores_equipos, public.invitaciones_equipos
from public, anon, authenticated, service_role;

revoke execute on function
  public.crear_equipo(text, text, text, text),
  public.invitar_jugador(bigint, uuid, text, text),
  public.responder_invitacion(bigint, boolean),
  public.cancelar_invitacion(bigint),
  public.cambiar_rol_jugador(bigint, uuid, text, text),
  public.retirar_jugador(bigint, uuid),
  public.salir_equipo(bigint),
  public.transferir_capitania(bigint, uuid),
  public.disolver_equipo(bigint),
  public.actualizar_logo_equipo(bigint, text),
  public.quitar_logo_equipo(bigint, text),
  public.desvincular_cuenta_riot(),
  public.vincular_cuenta_riot(uuid, text, text, text, text, text, smallint),
  public.anonimizar_perfil(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  privado.es_admin(),
  privado.equipos_que_capitaneo(),
  privado.crear_equipo(text, text, text, text),
  privado.invitar_jugador(bigint, uuid, text, text),
  privado.responder_invitacion(bigint, boolean),
  privado.cancelar_invitacion(bigint),
  privado.cambiar_rol_jugador(bigint, uuid, text, text),
  privado.retirar_jugador(bigint, uuid),
  privado.salir_equipo(bigint),
  privado.transferir_capitania(bigint, uuid),
  privado.disolver_equipo(bigint),
  privado.actualizar_logo_equipo(bigint, text),
  privado.quitar_logo_equipo(bigint, text),
  privado.desvincular_cuenta_riot(),
  public.crear_equipo(text, text, text, text),
  public.invitar_jugador(bigint, uuid, text, text),
  public.responder_invitacion(bigint, boolean),
  public.cancelar_invitacion(bigint),
  public.cambiar_rol_jugador(bigint, uuid, text, text),
  public.retirar_jugador(bigint, uuid),
  public.salir_equipo(bigint),
  public.transferir_capitania(bigint, uuid),
  public.disolver_equipo(bigint),
  public.actualizar_logo_equipo(bigint, text),
  public.quitar_logo_equipo(bigint, text),
  public.desvincular_cuenta_riot()
to authenticated;

grant execute on function
  privado.vincular_cuenta_riot(uuid, text, text, text, text, smallint, text),
  privado.anonimizar_perfil(uuid),
  public.vincular_cuenta_riot(uuid, text, text, text, text, text, smallint),
  public.anonimizar_perfil(uuid)
to service_role;

grant select on public.perfiles, public.rangos, public.equipos, public.jugadores_equipos
  to anon, authenticated;
grant insert (id, nombre_usuario), update (nombre_usuario) on public.perfiles
  to authenticated;
grant select on public.invitaciones_equipos to authenticated;
-- Sin puuid: la app no puede pedir select * en esta tabla.
grant select (
  id, perfil_id, nombre_juego, etiqueta, region, rango_id,
  rango_actualizado_en, verificada_en
) on public.cuentas_riot to anon, authenticated;

-- El servidor lee todo; escribe solo con funciones.
grant select on
  public.perfiles, public.rangos, public.cuentas_riot, public.equipos,
  public.jugadores_equipos, public.invitaciones_equipos
to service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.perfiles enable row level security;
alter table public.rangos enable row level security;
alter table public.cuentas_riot enable row level security;
alter table public.equipos enable row level security;
alter table public.jugadores_equipos enable row level security;
alter table public.invitaciones_equipos enable row level security;
-- Sin políticas: defensa adicional a la falta de GRANT.
alter table privado.roles_plataforma enable row level security;
alter table privado.auditoria enable row level security;

create policy perfiles_leer on public.perfiles
  for select to anon, authenticated using (true);
create policy perfiles_crear_propio on public.perfiles
  for insert to authenticated
  with check (id = (select auth.uid()));
create policy perfiles_editar_propio on public.perfiles
  for update to authenticated
  using (id = (select auth.uid()) and anonimizado_en is null)
  with check (id = (select auth.uid()) and anonimizado_en is null);

create policy rangos_leer on public.rangos
  for select to anon, authenticated using (true);

create policy cuentas_riot_leer_vinculadas on public.cuentas_riot
  for select to anon, authenticated using (perfil_id is not null);

create policy equipos_leer on public.equipos
  for select to anon, authenticated using (true);

create policy jugadores_equipos_leer on public.jugadores_equipos
  for select to anon, authenticated using (true);

create policy invitaciones_equipos_leer on public.invitaciones_equipos
  for select to authenticated
  using (
    perfil_id = (select auth.uid())
    or equipo_id in (select privado.equipos_que_capitaneo())
    or (select privado.es_admin())
  );

-- ---------------------------------------------------------------------------
-- Storage: logos de equipos
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp']);

-- El bucket es público: leer por URL no necesita política. SELECT y DELETE
-- permiten limpiar archivos. Sin UPDATE: cada logo es un nombre nuevo.
create policy logos_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and name ~ '^[0-9]+/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$'
    and (storage.foldername(name))[1] in (
      select e::text from privado.equipos_que_capitaneo() e
    )
  );
create policy logos_ver on storage.objects
  for select to authenticated
  using (
    bucket_id = 'logos'
    and (
      (storage.foldername(name))[1] in (
        select e::text from privado.equipos_que_capitaneo() e
      )
      or (select privado.es_admin())
    )
  );
create policy logos_borrar on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'logos'
    and (
      (storage.foldername(name))[1] in (
        select e::text from privado.equipos_que_capitaneo() e
      )
      or (select privado.es_admin())
    )
  );
