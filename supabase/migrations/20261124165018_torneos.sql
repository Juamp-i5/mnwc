-- Fase 2, primera parte: torneos y reparto de premios. Sin inscripciones ni pagos.
-- El porqué de cada decisión está en docs/modelo-base-datos.md (D9, D10 y D16).

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.torneos (
  id bigint generated always as identity primary key,
  nombre text not null,
  slug text not null,
  descripcion text,
  formato text not null,
  region text not null default 'LAN',
  rango_min_id smallint references public.rangos (id),
  rango_max_id smallint references public.rangos (id),
  tipo_horario text not null,
  inscripcion_abre_en timestamptz not null,
  inscripcion_cierra_en timestamptz not null,
  inicio_en timestamptz not null,
  cupo_equipos integer not null,
  minimo_equipos integer not null,
  cuota_centavos bigint not null,
  moneda text not null default 'USD',
  tipo_bolsa text not null,
  bolsa_fija_centavos bigint,
  bolsa_variable_pb integer,
  estado text not null default 'borrador',
  -- Distingue un borrador cancelado de un torneo publicado y cancelado.
  publicado_en timestamptz,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint torneos_nombre_ck
    check (char_length(nombre) between 3 and 80 and nombre = btrim(nombre)),
  constraint torneos_slug_uk unique (slug),
  constraint torneos_slug_ck
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 50),
  constraint torneos_descripcion_ck check (char_length(descripcion) between 1 and 5000),
  constraint torneos_formato_ck check (formato in (
    'eliminacion_directa', 'doble_eliminacion', 'suizo', 'round_robin', 'grupos', 'play_ins')),
  constraint torneos_region_ck check (region in ('LAN')),
  constraint torneos_rangos_ck check (rango_min_id <= rango_max_id),
  constraint torneos_tipo_horario_ck check (tipo_horario in ('fijo', 'flexible')),
  constraint torneos_fechas_ck check (
    inscripcion_abre_en < inscripcion_cierra_en and inscripcion_cierra_en <= inicio_en
  ),
  -- Riot pide 20 participantes: 4 equipos de 5 [S32].
  constraint torneos_equipos_ck check (minimo_equipos between 4 and cupo_equipos),
  constraint torneos_cuota_ck check (cuota_centavos >= 0),
  constraint torneos_moneda_ck check (moneda in ('USD')),
  constraint torneos_tipo_bolsa_ck check (tipo_bolsa in ('fija', 'variable')),
  -- Riot pide que al menos el 70 % de las inscripciones vaya a la bolsa. La
  -- fija se compara con el cupo lleno; numeric evita un desborde.
  constraint torneos_bolsa_ck check (
    case tipo_bolsa
      when 'fija' then
        bolsa_fija_centavos is not null
        and bolsa_variable_pb is null
        and bolsa_fija_centavos >= 0
        and bolsa_fija_centavos * 10000::numeric
          >= cuota_centavos * 7000::numeric * cupo_equipos
      else
        bolsa_variable_pb is not null
        and bolsa_fija_centavos is null
        and bolsa_variable_pb between 7000 and 10000
        and cuota_centavos > 0
    end
  ),
  constraint torneos_estado_ck
    check (estado in ('borrador', 'publicado', 'en_curso', 'finalizado', 'cancelado')),
  constraint torneos_publicado_ck check (
    case estado
      when 'borrador' then publicado_en is null
      when 'cancelado' then true
      else publicado_en is not null
    end
  )
);
create index torneos_estado_inicio_ix on public.torneos (estado, inicio_en);
create index torneos_rango_min_id_ix on public.torneos (rango_min_id);
create index torneos_rango_max_id_ix on public.torneos (rango_max_id);
create index torneos_creado_por_ix on public.torneos (creado_por);

create trigger torneos_actualizado_en before update on public.torneos
  for each row execute function privado.fijar_actualizado_en();

-- El índice del único también sirve a la FK.
create table public.premios_torneo (
  id bigint generated always as identity primary key,
  torneo_id bigint not null references public.torneos (id),
  lugar integer not null,
  porcentaje_pb integer not null,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  constraint premios_torneo_lugar_uk unique (torneo_id, lugar),
  constraint premios_torneo_lugar_ck check (lugar >= 1),
  constraint premios_torneo_porcentaje_ck check (porcentaje_pb between 1 and 10000)
);
create index premios_torneo_creado_por_ix on public.premios_torneo (creado_por);

-- ---------------------------------------------------------------------------
-- Auxiliares internas: nadie recibe EXECUTE.
-- Orden de bloqueo: perfil propio -> torneo.
-- ---------------------------------------------------------------------------

create function privado.exigir_admin() returns uuid
language plpgsql set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  if not privado.es_admin() then
    raise exception 'Solo un admin puede hacer esto' using errcode = '42501';
  end if;
  return v_perfil_id;
end;
$$;

create function privado.bloquear_torneo(p_torneo_id bigint) returns public.torneos
language plpgsql set search_path = '' as $$
declare
  v_torneo public.torneos;
begin
  select t.* into v_torneo from public.torneos t where t.id = p_torneo_id for update;
  if not found then
    raise exception 'El torneo no existe';
  end if;
  return v_torneo;
end;
$$;

create function privado.auditar_torneo(
  p_actor_id uuid, p_accion text, p_torneo_id bigint,
  p_antes public.torneos, p_despues public.torneos, p_motivo text
) returns void
language sql set search_path = '' as $$
  insert into privado.auditoria
    (actor_id, accion, tabla, registro_id, antes, despues, motivo)
  values (p_actor_id, p_accion, 'torneos', p_torneo_id::text,
    to_jsonb(p_antes), to_jsonb(p_despues), p_motivo);
$$;

-- Lo que un torneo debe cumplir para estar publicado.
create function privado.exigir_publicable(p_torneo public.torneos, p_revisar_cierre boolean)
returns void
language plpgsql set search_path = '' as $$
begin
  -- Hasta que haya pagos [S1][S2].
  if p_torneo.cuota_centavos > 0 then
    raise exception 'Todavía no se pueden publicar torneos con cuota';
  end if;
  if p_revisar_cierre and p_torneo.inscripcion_cierra_en <= now() then
    raise exception 'El cierre de inscripciones ya pasó';
  end if;
  if (
    select coalesce(sum(p.porcentaje_pb), 0)
    from public.premios_torneo p where p.torneo_id = p_torneo.id
  ) <> 10000 then
    raise exception 'Los premios deben sumar 100 %%';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Operaciones de torneos: solo admins, auditadas
-- ---------------------------------------------------------------------------

-- p_datos usa los nombres de las columnas. Solo se leen las editables: región,
-- moneda, estado y autor no salen de ahí.
create function privado.crear_torneo(p_slug text, p_datos jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_datos public.torneos := jsonb_populate_record(null::public.torneos, p_datos);
  v_torneo public.torneos;
begin
  insert into public.torneos (
    nombre, slug, descripcion, formato, rango_min_id, rango_max_id, tipo_horario,
    inscripcion_abre_en, inscripcion_cierra_en, inicio_en, cupo_equipos,
    minimo_equipos, cuota_centavos, tipo_bolsa, bolsa_fija_centavos,
    bolsa_variable_pb, creado_por
  ) values (
    btrim(v_datos.nombre), p_slug, v_datos.descripcion, v_datos.formato,
    v_datos.rango_min_id, v_datos.rango_max_id, v_datos.tipo_horario,
    v_datos.inscripcion_abre_en, v_datos.inscripcion_cierra_en, v_datos.inicio_en,
    v_datos.cupo_equipos, v_datos.minimo_equipos, v_datos.cuota_centavos,
    v_datos.tipo_bolsa, v_datos.bolsa_fija_centavos, v_datos.bolsa_variable_pb,
    v_admin_id
  ) returning * into v_torneo;

  -- Por ahora el 1.º lugar se lleva todo.
  insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
  values (v_torneo.id, 1, 10000, v_admin_id);

  perform privado.auditar_torneo(
    v_admin_id, 'crear_torneo', v_torneo.id, null, v_torneo, null);
  return v_torneo.id;
end;
$$;

create function privado.editar_torneo(p_torneo_id bigint, p_datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_datos public.torneos := jsonb_populate_record(null::public.torneos, p_datos);
  v_despues public.torneos;
begin
  if v_antes.estado not in ('borrador', 'publicado') then
    raise exception 'El torneo ya no se puede editar';
  end if;

  update public.torneos t set
    nombre = btrim(v_datos.nombre),
    descripcion = v_datos.descripcion,
    formato = v_datos.formato,
    rango_min_id = v_datos.rango_min_id,
    rango_max_id = v_datos.rango_max_id,
    tipo_horario = v_datos.tipo_horario,
    inscripcion_abre_en = v_datos.inscripcion_abre_en,
    inscripcion_cierra_en = v_datos.inscripcion_cierra_en,
    inicio_en = v_datos.inicio_en,
    cupo_equipos = v_datos.cupo_equipos,
    minimo_equipos = v_datos.minimo_equipos,
    cuota_centavos = v_datos.cuota_centavos,
    tipo_bolsa = v_datos.tipo_bolsa,
    bolsa_fija_centavos = v_datos.bolsa_fija_centavos,
    bolsa_variable_pb = v_datos.bolsa_variable_pb
  where t.id = p_torneo_id
  returning t.* into v_despues;

  -- Con la inscripción ya cerrada se puede corregir lo demás.
  if v_despues.estado = 'publicado' then
    perform privado.exigir_publicable(
      v_despues, v_despues.inscripcion_cierra_en <> v_antes.inscripcion_cierra_en);
  end if;

  perform privado.auditar_torneo(
    v_admin_id, 'editar_torneo', p_torneo_id, v_antes, v_despues, null);
end;
$$;

create function privado.publicar_torneo(p_torneo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_despues public.torneos;
begin
  if v_antes.estado <> 'borrador' then
    raise exception 'Solo se publica un borrador';
  end if;
  perform privado.exigir_publicable(v_antes, true);

  update public.torneos t set estado = 'publicado', publicado_en = now()
  where t.id = p_torneo_id
  returning t.* into v_despues;
  perform privado.auditar_torneo(
    v_admin_id, 'publicar_torneo', p_torneo_id, v_antes, v_despues, null);
end;
$$;

create function privado.cancelar_torneo(p_torneo_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_despues public.torneos;
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  if v_antes.estado not in ('borrador', 'publicado', 'en_curso') then
    raise exception 'El torneo ya terminó o está cancelado';
  end if;

  update public.torneos t set estado = 'cancelado'
  where t.id = p_torneo_id
  returning t.* into v_despues;
  perform privado.auditar_torneo(
    v_admin_id, 'cancelar_torneo', p_torneo_id, v_antes, v_despues, btrim(p_motivo));
end;
$$;

-- ---------------------------------------------------------------------------
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

-- La app solo lo usa para decidir qué mostrar; cada función lo comprueba.
create function public.es_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select privado.es_admin(); $$;

create function public.crear_torneo(p_slug text, p_datos jsonb) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.crear_torneo(p_slug, p_datos); $$;

create function public.editar_torneo(p_torneo_id bigint, p_datos jsonb) returns void
language sql security invoker set search_path = ''
as $$ select privado.editar_torneo(p_torneo_id, p_datos); $$;

create function public.publicar_torneo(p_torneo_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.publicar_torneo(p_torneo_id); $$;

create function public.cancelar_torneo(p_torneo_id bigint, p_motivo text) returns void
language sql security invoker set search_path = ''
as $$ select privado.cancelar_torneo(p_torneo_id, p_motivo); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13)
-- ---------------------------------------------------------------------------

revoke all on public.torneos, public.premios_torneo
  from public, anon, authenticated, service_role;
grant select on public.torneos, public.premios_torneo
  to anon, authenticated, service_role;

revoke execute on function
  privado.exigir_admin(),
  privado.bloquear_torneo(bigint),
  privado.auditar_torneo(uuid, text, bigint, public.torneos, public.torneos, text),
  privado.exigir_publicable(public.torneos, boolean),
  privado.crear_torneo(text, jsonb),
  privado.editar_torneo(bigint, jsonb),
  privado.publicar_torneo(bigint),
  privado.cancelar_torneo(bigint, text),
  public.es_admin(),
  public.crear_torneo(text, jsonb),
  public.editar_torneo(bigint, jsonb),
  public.publicar_torneo(bigint),
  public.cancelar_torneo(bigint, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.crear_torneo(text, jsonb),
  privado.editar_torneo(bigint, jsonb),
  privado.publicar_torneo(bigint),
  privado.cancelar_torneo(bigint, text),
  public.es_admin(),
  public.crear_torneo(text, jsonb),
  public.editar_torneo(bigint, jsonb),
  public.publicar_torneo(bigint),
  public.cancelar_torneo(bigint, text)
to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: un borrador, aunque esté cancelado, solo lo ve un admin
-- ---------------------------------------------------------------------------

alter table public.torneos enable row level security;
alter table public.premios_torneo enable row level security;

create policy torneos_leer_publicados on public.torneos
  for select to anon using (publicado_en is not null);
create policy torneos_leer on public.torneos
  for select to authenticated
  using (publicado_en is not null or (select privado.es_admin()));

-- La subconsulta aplica la RLS de torneos.
create policy premios_torneo_leer on public.premios_torneo
  for select to anon, authenticated
  using (exists (select 1 from public.torneos t where t.id = torneo_id));
