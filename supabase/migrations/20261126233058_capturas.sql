-- Fase 4, séptima parte: capturas en los reportes y corrección de un resultado
-- por un admin (D21, S42).

-- ---------------------------------------------------------------------------
-- Storage: bucket privado de capturas
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('capturas', 'capturas', false, 2097152, array['image/png', 'image/jpeg', 'image/webp']);

-- Sube el capitán, solo en la carpeta de un partido de su equipo que espera
-- reporte y con un nombre nuevo (uuid). Sin UPDATE ni DELETE: son evidencia.
create policy capturas_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'capturas'
    and name ~ '^[0-9]+/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$'
    and (storage.foldername(name))[1] in (
      select p.id::text from public.partidos p
      where p.id in (select privado.mis_partidos())
        and p.estado in ('listo', 'en_revision')
    )
  );
-- Leen los capitanes del partido y el admin.
create policy capturas_ver on storage.objects
  for select to authenticated
  using (
    bucket_id = 'capturas'
    and (
      (storage.foldername(name))[1] in (select m::text from privado.mis_partidos() m)
      or (select privado.es_admin())
    )
  );

-- ---------------------------------------------------------------------------
-- Reportar: ahora con captura opcional
-- ---------------------------------------------------------------------------

drop function public.reportar_resultado(bigint, bigint, smallint, smallint, boolean);
drop function privado.reportar_resultado(bigint, bigint, smallint, smallint, boolean);

-- Dos reportes iguales confirman; distintos, lo revisa un admin (D21).
create function privado.reportar_resultado(
  p_partido_id bigint, p_ganador_id bigint, p_juegos_a smallint, p_juegos_b smallint,
  p_por_ausencia boolean, p_captura_ruta text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_partido public.partidos := privado.bloquear_partido(p_partido_id);
  v_ausencia boolean := coalesce(p_por_ausencia, false);
  v_lado bigint;
  v_otro public.reportes_partido;
begin
  if v_partido.estado = 'pendiente' then
    raise exception 'El partido no está listo';
  end if;
  if v_partido.estado not in ('listo', 'en_revision') then
    raise exception 'El partido ya no recibe reportes';
  end if;
  v_lado := privado.lado_del_capitan(v_partido);
  perform 1 from public.reportes_partido r
  where r.partido_id = p_partido_id and r.participante_id = v_lado;
  if found then
    raise exception 'Tu equipo ya reportó este partido';
  end if;
  perform privado.validar_marcador(
    v_partido, p_ganador_id, p_juegos_a, p_juegos_b, v_ausencia);

  -- reportes_partido_captura_ck exige la carpeta de este partido.
  insert into public.reportes_partido (partido_id, participante_id, reportado_por,
    ganador_id, juegos_a, juegos_b, por_ausencia, captura_ruta)
  values (p_partido_id, v_lado, v_perfil_id, p_ganador_id, p_juegos_a, p_juegos_b,
    v_ausencia, p_captura_ruta);

  -- En revisión, un reporte tardío ayuda al admin pero no decide nada.
  if v_partido.estado = 'en_revision' then
    return;
  end if;

  select r.* into v_otro from public.reportes_partido r
  where r.partido_id = p_partido_id and r.participante_id <> v_lado;
  if not found then
    perform privado.avisar_partido(p_partido_id, 'resultado_reportado', v_perfil_id);
  elsif (v_otro.ganador_id, v_otro.juegos_a, v_otro.juegos_b, v_otro.por_ausencia)
    is not distinct from (p_ganador_id, p_juegos_a, p_juegos_b, v_ausencia)
  then
    perform privado.confirmar_partido(
      p_partido_id, p_ganador_id, p_juegos_a, p_juegos_b, v_ausencia, null);
  else
    update public.partidos p set estado = 'en_revision', motivo_revision = 'reportes_distintos'
    where p.id = p_partido_id;
    perform privado.avisar_partido(p_partido_id, 'partido_en_revision');
  end if;
end;
$$;

create function public.reportar_resultado(
  p_partido_id bigint, p_ganador_id bigint, p_juegos_a smallint default null,
  p_juegos_b smallint default null, p_por_ausencia boolean default false,
  p_captura_ruta text default null
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.reportar_resultado(
    p_partido_id, p_ganador_id, p_juegos_a, p_juegos_b, p_por_ausencia, p_captura_ruta);
$$;

-- ---------------------------------------------------------------------------
-- Corregir un resultado confirmado [S42]
-- ---------------------------------------------------------------------------

-- Solo un admin, con motivo y auditado, mientras lo que el partido alimenta no
-- se haya jugado ni reportado. En suizo, mientras no haya una ronda después.
-- Si cambia el ganador, cambia también quién ocupa los lados siguientes.
create function privado.corregir_partido(
  p_partido_id bigint, p_ganador_id bigint, p_motivo text, p_por_ausencia boolean,
  p_juegos_a smallint, p_juegos_b smallint
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.partidos;
  v_despues public.partidos;
  v_ausencia boolean := coalesce(p_por_ausencia, false);
  v_perdedor bigint;
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  v_antes := privado.bloquear_partido(p_partido_id);
  if v_antes.estado <> 'confirmado' then
    raise exception 'Solo se corrige un partido confirmado';
  end if;
  perform privado.validar_marcador(v_antes, p_ganador_id, p_juegos_a, p_juegos_b, v_ausencia);

  perform 1 from public.partidos p
  where p.id in (v_antes.siguiente_ganador_id, v_antes.siguiente_perdedor_id)
  order by p.id
  for update;
  if exists (
    select 1 from public.partidos p
    where p.id in (v_antes.siguiente_ganador_id, v_antes.siguiente_perdedor_id)
      and (p.estado not in ('pendiente', 'listo')
        or exists (select 1 from public.reportes_partido r where r.partido_id = p.id))
  ) then
    raise exception 'El partido siguiente ya se jugó o se reportó; no se puede corregir';
  end if;
  if exists (
    select 1 from public.etapas e
    join public.partidos p on p.etapa_id = e.id and p.ronda > v_antes.ronda
    where e.id = v_antes.etapa_id and e.tipo = 'suizo'
  ) then
    raise exception 'Ya hay una ronda después; no se puede corregir';
  end if;

  v_perdedor := case when p_ganador_id = v_antes.participante_a_id
    then v_antes.participante_b_id else v_antes.participante_a_id end;
  update public.partidos p set
    ganador_id = p_ganador_id, juegos_a = p_juegos_a, juegos_b = p_juegos_b,
    por_ausencia = v_ausencia, confirmado_en = now(), confirmado_por = v_admin_id
  where p.id = p_partido_id
  returning p.* into v_despues;

  if p_ganador_id is distinct from v_antes.ganador_id then
    update public.partidos p set
      participante_a_id = case when s.lado = 'a' then s.nuevo else p.participante_a_id end,
      participante_b_id = case when s.lado = 'b' then s.nuevo else p.participante_b_id end
    from (values
      (v_antes.siguiente_ganador_id, v_antes.lado_ganador, p_ganador_id),
      (v_antes.siguiente_perdedor_id, v_antes.lado_perdedor, v_perdedor)
    ) as s (id, lado, nuevo)
    where s.id is not null and p.id = s.id;
  end if;

  perform privado.avisar_partido(p_partido_id, 'partido_resuelto');
  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, despues, motivo)
  values (v_admin_id, 'corregir_partido', 'partidos', p_partido_id::text,
    to_jsonb(v_antes), to_jsonb(v_despues), btrim(p_motivo));
end;
$$;

create function public.corregir_partido(
  p_partido_id bigint, p_ganador_id bigint, p_motivo text,
  p_por_ausencia boolean default false, p_juegos_a smallint default null,
  p_juegos_b smallint default null
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.corregir_partido(
    p_partido_id, p_ganador_id, p_motivo, p_por_ausencia, p_juegos_a, p_juegos_b);
$$;

-- ---------------------------------------------------------------------------
-- Permisos (D13)
-- ---------------------------------------------------------------------------

revoke execute on function
  privado.reportar_resultado(bigint, bigint, smallint, smallint, boolean, text),
  public.reportar_resultado(bigint, bigint, smallint, smallint, boolean, text),
  privado.corregir_partido(bigint, bigint, text, boolean, smallint, smallint),
  public.corregir_partido(bigint, bigint, text, boolean, smallint, smallint)
from public, anon, authenticated, service_role;
grant execute on function
  privado.reportar_resultado(bigint, bigint, smallint, smallint, boolean, text),
  public.reportar_resultado(bigint, bigint, smallint, smallint, boolean, text),
  privado.corregir_partido(bigint, bigint, text, boolean, smallint, smallint),
  public.corregir_partido(bigint, bigint, text, boolean, smallint, smallint)
to authenticated;
