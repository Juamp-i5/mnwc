-- Torneos completos, parte 1 (roadmap de Carlos, 30 nov 2026): portada,
-- fecha de fin y calendario de partidos.
--
-- - Portada: imagen pública que sube un admin (bucket portadas, 2 MB).
-- - fin_en: cuándo termina el torneo, opcional y solo informativo.
-- - programado_en: fecha y hora de cada partido, la pone un admin. Si un
--   partido está programado, el plazo para empezar y reportar cuenta desde esa
--   hora y no desde que quedó listo.

alter table public.torneos
  add column portada_ruta text,
  add column fin_en timestamptz,
  -- Ruta <id del torneo>/<uuid>.<ext>: nunca una URL ni la carpeta de otro.
  add constraint torneos_portada_ruta_ck check (
    portada_ruta ~ ('^' || id::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$')
  ),
  add constraint torneos_fin_ck check (fin_en > inicio_en);

alter table public.partidos add column programado_en timestamptz;
create index partidos_programado_ix on public.partidos (programado_en)
  where programado_en is not null;

-- ---------------------------------------------------------------------------
-- Storage: portadas de torneos
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portadas', 'portadas', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']);

-- Pública por URL; solo los admins suben, ven el listado y borran.
create policy portadas_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'portadas'
    and name ~ '^[0-9]+/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$'
    and (select privado.es_admin())
  );
create policy portadas_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'portadas' and (select privado.es_admin()));
create policy portadas_borrar on storage.objects
  for delete to authenticated
  using (bucket_id = 'portadas' and (select privado.es_admin()));

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Plazo de un partido (D21): con hora programada, cuenta desde esa hora.
create or replace function public.reportar_antes_de(p public.partidos) returns timestamptz
language sql stable security invoker set search_path = '' as $$
  select case when p.listo_en is not null then
    greatest(p.listo_en, coalesce(p.programado_en, t.inicio_en))
      + interval '15 minutes' + p.mejor_de * interval '1 hour' + interval '10 minutes'
  end
  from public.torneos t where t.id = p.torneo_id;
$$;

-- p_ruta nula quita la portada. El CHECK de la tabla valida la carpeta.
create function privado.actualizar_portada_torneo(p_torneo_id bigint, p_ruta text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_despues public.torneos;
begin
  if p_ruta is not null then
    perform 1 from storage.objects o where o.bucket_id = 'portadas' and o.name = p_ruta;
    if not found then
      raise exception 'La imagen no existe';
    end if;
  end if;
  update public.torneos t set portada_ruta = p_ruta where t.id = p_torneo_id
  returning t.* into v_despues;
  perform privado.auditar_torneo(
    v_admin_id, 'actualizar_portada', p_torneo_id, v_antes, v_despues, null);
end;
$$;

-- p_programado_en nulo quita la hora. Un partido ya resuelto no se mueve.
create function privado.programar_partido(p_partido_id bigint, p_programado_en timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.partidos;
begin
  select p.* into v_antes from public.partidos p where p.id = p_partido_id for update;
  if not found then
    raise exception 'El partido no existe';
  end if;
  if v_antes.estado in ('confirmado', 'bye') then
    raise exception 'El partido ya terminó';
  end if;

  update public.partidos p set programado_en = p_programado_en where p.id = p_partido_id;
  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, despues)
  values (v_admin_id, 'programar_partido', 'partidos', p_partido_id::text,
    jsonb_build_object('programado_en', v_antes.programado_en),
    jsonb_build_object('programado_en', p_programado_en));
end;
$$;

create function public.actualizar_portada_torneo(p_torneo_id bigint, p_ruta text default null)
returns void
language sql security invoker set search_path = ''
as $$ select privado.actualizar_portada_torneo(p_torneo_id, p_ruta); $$;

create function public.programar_partido(
  p_partido_id bigint, p_programado_en timestamptz default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.programar_partido(p_partido_id, p_programado_en); $$;

-- Las de partidos, más la fecha de fin.
create or replace function privado.crear_torneo(p_slug text, p_datos jsonb) returns bigint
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
    bolsa_variable_pb, equipos_por_grupo, clasifican_por_grupo, fin_en, creado_por
  ) values (
    btrim(v_datos.nombre), p_slug, v_datos.descripcion, v_datos.formato,
    v_datos.rango_min_id, v_datos.rango_max_id, v_datos.tipo_horario,
    v_datos.inscripcion_abre_en, v_datos.inscripcion_cierra_en, v_datos.inicio_en,
    v_datos.cupo_equipos, v_datos.minimo_equipos, v_datos.cuota_centavos,
    v_datos.tipo_bolsa, v_datos.bolsa_fija_centavos, v_datos.bolsa_variable_pb,
    v_datos.equipos_por_grupo, v_datos.clasifican_por_grupo, v_datos.fin_en, v_admin_id
  ) returning * into v_torneo;

  -- Por ahora el 1.º lugar se lleva todo.
  insert into public.premios_torneo (torneo_id, lugar, porcentaje_pb, creado_por)
  values (v_torneo.id, 1, 10000, v_admin_id);

  perform privado.auditar_torneo(
    v_admin_id, 'crear_torneo', v_torneo.id, null, v_torneo, null);
  return v_torneo.id;
end;
$$;

create or replace function privado.editar_torneo(p_torneo_id bigint, p_datos jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_datos public.torneos := jsonb_populate_record(null::public.torneos, p_datos);
  v_inscritos integer := privado.contar_inscritos(p_torneo_id);
  v_despues public.torneos;
begin
  if v_antes.estado not in ('borrador', 'publicado') then
    raise exception 'El torneo ya no se puede editar';
  end if;

  -- Desde la primera inscripción [S19].
  if v_inscritos > 0 then
    if (
      v_antes.formato, v_antes.rango_min_id, v_antes.rango_max_id, v_antes.cuota_centavos,
      v_antes.tipo_bolsa, v_antes.bolsa_fija_centavos, v_antes.bolsa_variable_pb,
      v_antes.equipos_por_grupo, v_antes.clasifican_por_grupo
    ) is distinct from (
      v_datos.formato, v_datos.rango_min_id, v_datos.rango_max_id, v_datos.cuota_centavos,
      v_datos.tipo_bolsa, v_datos.bolsa_fija_centavos, v_datos.bolsa_variable_pb,
      v_datos.equipos_por_grupo, v_datos.clasifican_por_grupo
    ) then
      raise exception 'Con equipos inscritos no cambian la cuota, la bolsa, el formato, los grupos ni los rangos';
    end if;
    if v_datos.cupo_equipos < v_inscritos then
      raise exception 'El cupo no puede ser menor que los equipos inscritos (%)', v_inscritos;
    end if;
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
    bolsa_variable_pb = v_datos.bolsa_variable_pb,
    equipos_por_grupo = v_datos.equipos_por_grupo,
    clasifican_por_grupo = v_datos.clasifican_por_grupo,
    fin_en = v_datos.fin_en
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

-- ---------------------------------------------------------------------------
-- Permisos (D13). create or replace conserva los permisos anteriores.
-- ---------------------------------------------------------------------------

revoke execute on function
  privado.actualizar_portada_torneo(bigint, text),
  privado.programar_partido(bigint, timestamptz),
  public.actualizar_portada_torneo(bigint, text),
  public.programar_partido(bigint, timestamptz)
from public, anon, authenticated, service_role;

grant execute on function
  privado.actualizar_portada_torneo(bigint, text),
  privado.programar_partido(bigint, timestamptz),
  public.actualizar_portada_torneo(bigint, text),
  public.programar_partido(bigint, timestamptz)
to authenticated;
