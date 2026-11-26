-- Fase 4, sexta parte: play-ins. Las semillas que no caben en la llave
-- principal juegan una ronda por los lugares que faltan; los ganadores y los
-- que entran directo juegan la llave (D23).

-- ---------------------------------------------------------------------------
-- Iniciar, cerrar la etapa y finalizar. create or replace conserva permisos.
-- ---------------------------------------------------------------------------

create or replace function privado.iniciar_torneo(p_torneo_id bigint, p_datos jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_despues public.torneos;
  v_inscritos integer := privado.contar_inscritos(p_torneo_id);
  v_grupos integer;
  v_etapa_id bigint;
  v_datos jsonb := p_datos;
  v_principal integer;
  v_inscripciones bigint[] := array(
    select i.id from public.inscripciones i
    where i.torneo_id = p_torneo_id and i.estado = 'confirmada');
begin
  if v_antes.estado <> 'publicado' then
    raise exception 'El torneo no está publicado';
  end if;
  if now() < v_antes.inscripcion_cierra_en then
    raise exception 'Las inscripciones siguen abiertas';
  end if;
  if v_inscritos < v_antes.minimo_equipos then
    raise exception 'No se alcanzó el mínimo de equipos';
  end if;
  if v_antes.formato = 'round_robin' and (p_datos ->> 'grupos') is distinct from '1' then
    raise exception 'Un round robin se juega en un solo grupo';
  end if;
  -- Las rondas para que solo uno pueda ganarlas todas [S36].
  if v_antes.formato = 'suizo'
    and (p_datos ->> 'rondas') is distinct from ceil(log(2, v_inscritos))::text
  then
    raise exception 'Un suizo de % equipos se juega a % rondas',
      v_inscritos, ceil(log(2, v_inscritos));
  end if;
  -- Play-ins: la llave principal es la potencia de 2 que cabe; los que no
  -- caben juegan por los lugares que faltan [S38]. El servidor dice quiénes.
  if v_antes.formato = 'play_ins' then
    v_principal := power(2, floor(log(2, v_inscritos)))::integer;
    if v_principal = v_inscritos then
      raise exception 'Con % equipos la llave queda completa; no hacen falta play-ins',
        v_inscritos;
    end if;
    v_inscripciones := array(
      select x.inscripcion_id
      from jsonb_to_recordset(coalesce(p_datos -> 'participantes', '[]'))
        as x (inscripcion_id bigint)
      where x.inscripcion_id = any (v_inscripciones));
    if cardinality(v_inscripciones) <> 2 * (v_inscritos - v_principal) then
      raise exception 'Con % equipos juegan % los play-ins',
        v_inscritos, 2 * (v_inscritos - v_principal);
    end if;
  end if;
  if v_antes.formato = 'grupos' then
    v_grupos := ceil(v_inscritos::numeric / v_antes.equipos_por_grupo);
    if (p_datos ->> 'grupos') is distinct from v_grupos::text then
      raise exception 'Con % equipos y grupos de % se forman % grupos',
        v_inscritos, v_antes.equipos_por_grupo, v_grupos;
    end if;
    v_datos := p_datos || jsonb_build_object('clasifican', v_antes.clasifican_por_grupo);
  end if;

  update public.torneos t set estado = 'en_curso'
  where t.id = p_torneo_id
  returning t.* into v_despues;
  v_etapa_id := privado.guardar_etapa(v_despues, 1::smallint,
    case v_antes.formato
      when 'grupos' then 'round_robin'
      when 'play_ins' then 'eliminacion_directa'
      else v_antes.formato
    end,
    v_datos, v_admin_id, v_inscripciones);

  -- Más equipos de los que pasan en cada grupo, sin pasar del tamaño.
  if v_antes.formato = 'grupos' and exists (
    select 1 from public.participantes_etapa pe
    where pe.etapa_id = v_etapa_id
    group by pe.grupo
    having count(*) <= v_antes.clasifican_por_grupo
      or count(*) > v_antes.equipos_por_grupo
  ) then
    raise exception 'Cada grupo debe tener más equipos de los que pasan y no más de %',
      v_antes.equipos_por_grupo;
  end if;

  perform privado.auditar_torneo(
    v_admin_id, 'iniciar_torneo', p_torneo_id, v_antes, v_despues, null);
end;
$$;

create or replace function privado.cerrar_etapa(p_etapa_id bigint, p_datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_etapa public.etapas;
  v_torneo public.torneos;
  v_clasificados bigint[];
begin
  select e.* into v_etapa from public.etapas e where e.id = p_etapa_id;
  if not found then
    raise exception 'La etapa no existe';
  end if;
  v_torneo := privado.bloquear_torneo(v_etapa.torneo_id);
  select e.* into v_etapa from public.etapas e where e.id = p_etapa_id for update;
  if v_torneo.estado <> 'en_curso' or v_etapa.estado <> 'en_curso' then
    raise exception 'La etapa no está en curso';
  end if;
  if not (
    (v_etapa.tipo = 'round_robin' and v_etapa.clasifican is not null)
    or (v_torneo.formato = 'play_ins' and v_etapa.numero = 1)
  ) then
    raise exception 'Esta etapa no tiene una fase siguiente';
  end if;
  perform 1 from public.partidos p
  where p.etapa_id = p_etapa_id and p.estado not in ('confirmado', 'bye');
  if found then
    raise exception 'Faltan partidos por confirmar';
  end if;

  if v_torneo.formato = 'play_ins' then
    -- Los que entraron directo y los ganadores de los play-ins.
    v_clasificados := array(
      select i.id from public.inscripciones i
      where i.torneo_id = v_torneo.id and i.estado = 'confirmada'
        and not exists (
          select 1 from public.participantes_etapa pe
          where pe.etapa_id = p_etapa_id and pe.inscripcion_id = i.id)
      union all
      select pe.inscripcion_id
      from public.partidos p
      join public.participantes_etapa pe on pe.id = p.ganador_id
      where p.etapa_id = p_etapa_id);
  else
  -- Un empate en el corte deja más clasificados de los que caben.
  select array_agg(pe.inscripcion_id) into v_clasificados
  from public.clasificaciones c
  join public.participantes_etapa pe on pe.id = c.participante_id
  where c.etapa_id = p_etapa_id and c.posicion <= v_etapa.clasifican;
  if cardinality(v_clasificados) <> (
    select count(distinct pe.grupo) * v_etapa.clasifican
    from public.participantes_etapa pe where pe.etapa_id = p_etapa_id
  ) then
    raise exception 'Hay un empate en el pase; desempátalo';
  end if;
  end if;

  update public.etapas e set estado = 'finalizada' where e.id = p_etapa_id;
  perform privado.guardar_etapa(v_torneo, (v_etapa.numero + 1)::smallint,
    'eliminacion_directa', p_datos, v_admin_id, v_clasificados);

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, despues)
  values (v_admin_id, 'cerrar_etapa', 'etapas', p_etapa_id::text,
    jsonb_build_object('clasificados', v_clasificados));
end;
$$;

create or replace function privado.finalizar_torneo(p_torneo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_despues public.torneos;
  v_etapa public.etapas;
begin
  if v_antes.estado <> 'en_curso' then
    raise exception 'El torneo no está en curso';
  end if;
  perform 1 from public.partidos p
  where p.torneo_id = p_torneo_id and p.estado not in ('confirmado', 'bye', 'vacio');
  if found then
    raise exception 'Faltan partidos por confirmar';
  end if;
  select e.* into v_etapa from public.etapas e
  where e.torneo_id = p_torneo_id order by e.numero desc limit 1;

  if v_etapa.tipo in ('eliminacion_directa', 'doble_eliminacion') then
    -- El campeón gana el último partido jugado. Los demás, por su última
    -- derrota: más tarde en la llave, mejor lugar; empatan los de la misma.
    with derrotas as (
      select pe.id, pe.inscripcion_id, max(privado.orden_en_llave(p.llave, p.ronda)) as orden
      from public.participantes_etapa pe
      left join public.partidos p
        on p.etapa_id = v_etapa.id and p.estado = 'confirmado'
        and pe.id in (p.participante_a_id, p.participante_b_id) and p.ganador_id <> pe.id
      where pe.etapa_id = v_etapa.id
      group by pe.id, pe.inscripcion_id
    ),
    campeon as (
      select p.ganador_id as id from public.partidos p
      where p.etapa_id = v_etapa.id and p.estado = 'confirmado'
      order by privado.orden_en_llave(p.llave, p.ronda) desc
      limit 1
    )
    update public.inscripciones i
    set lugar = case when d.id = c.id then 1 else 1 + (
      select count(*) from derrotas o
      where o.id <> d.id and (o.id = c.id or o.orden > d.orden)
    ) end
    from derrotas d cross join campeon c
    where i.id = d.inscripcion_id;

    update public.inscripciones i
    set lugar = (
      select count(*) from public.participantes_etapa f where f.etapa_id = v_etapa.id
    ) + (c.posicion - e.clasifican - 1) * e.grupos + 1
    from public.clasificaciones c
    join public.etapas e on e.id = c.etapa_id
    join public.participantes_etapa pe on pe.id = c.participante_id
    where e.torneo_id = p_torneo_id and e.numero < v_etapa.numero
      and c.posicion > e.clasifican and i.id = pe.inscripcion_id;

    -- Los que perdieron en play-ins, todos después de los de la llave.
    update public.inscripciones i
    set lugar = (
      select count(*) from public.participantes_etapa f where f.etapa_id = v_etapa.id
    ) + 1
    from public.participantes_etapa pe
    join public.etapas e on e.id = pe.etapa_id
    where e.torneo_id = p_torneo_id and e.numero < v_etapa.numero
      and e.tipo = 'eliminacion_directa' and i.id = pe.inscripcion_id
      and not exists (
        select 1 from public.participantes_etapa f
        where f.etapa_id = v_etapa.id and f.inscripcion_id = pe.inscripcion_id);
  elsif (v_etapa.tipo = 'round_robin' and v_etapa.grupos = 1) or v_etapa.tipo = 'suizo' then
    if v_etapa.tipo = 'suizo' and (
      select count(distinct p.ronda) from public.partidos p where p.etapa_id = v_etapa.id
    ) < v_etapa.rondas then
      raise exception 'Faltan rondas por jugar';
    end if;
    if exists (
      select 1 from public.clasificaciones c
      join public.premios_torneo pr
        on pr.torneo_id = p_torneo_id and pr.lugar = c.posicion
      where c.etapa_id = v_etapa.id
      group by c.posicion having count(*) > 1
    ) then
      raise exception 'Hay un empate en un lugar con premio; desempátalo';
    end if;
    update public.inscripciones i set lugar = c.posicion
    from public.clasificaciones c
    join public.participantes_etapa pe on pe.id = c.participante_id
    where c.etapa_id = v_etapa.id and i.id = pe.inscripcion_id;
  else
    raise exception 'Este formato todavía no se puede finalizar';
  end if;

  update public.etapas e set estado = 'finalizada'
  where e.torneo_id = p_torneo_id and e.estado <> 'finalizada';
  update public.torneos t set estado = 'finalizado'
  where t.id = p_torneo_id
  returning t.* into v_despues;
  perform privado.auditar_torneo(
    v_admin_id, 'finalizar_torneo', p_torneo_id, v_antes, v_despues, null);
end;
$$;

