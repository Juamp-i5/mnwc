-- Fase 4, tercera parte: grupos. Una fase de round robin por grupos y, después,
-- eliminación directa con los primeros de cada grupo (D23).

-- guardar_etapa recibe ahora qué inscripciones esperar: en la primera etapa,
-- las confirmadas; en la siguiente, las clasificadas.
drop function privado.guardar_etapa(public.torneos, smallint, text, jsonb, uuid);

create function privado.guardar_etapa(
  p_torneo public.torneos, p_numero smallint, p_tipo text, p_datos jsonb,
  p_admin_id uuid, p_inscripciones bigint[]
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_etapa public.etapas;
  v_partido public.partidos;
  v_id bigint;
  v_inscritos integer;
  v_es_eliminacion boolean := p_tipo in ('eliminacion_directa', 'doble_eliminacion');
begin
  -- La siembra: cada inscripción esperada, una vez, con semillas de 1 a n. En
  -- la primera etapa son las confirmadas; después, las clasificadas.
  v_inscritos := cardinality(p_inscripciones);
  if (
    select count(*) <> v_inscritos
      or count(distinct x.inscripcion_id) <> count(*)
      or count(*) filter (where x.inscripcion_id = any (p_inscripciones)) <> count(*)
    from jsonb_to_recordset(coalesce(p_datos -> 'participantes', '[]'))
      as x (inscripcion_id bigint, semilla smallint)
  ) then
    if p_numero = 1 then
      raise exception 'La siembra debe incluir a cada equipo inscrito una vez';
    end if;
    raise exception 'La siembra debe incluir a cada equipo clasificado una vez';
  end if;
  if (
    select min(x.semilla) <> 1 or max(x.semilla) <> count(*)
      or count(distinct x.semilla) <> count(*)
    from jsonb_to_recordset(p_datos -> 'participantes') as x (semilla smallint)
  ) then
    raise exception 'Las semillas van de 1 al número de equipos';
  end if;

  if exists (
    select 1 from privado.partidos_llave(p_datos) x
    group by x.clave having count(*) > 1 or x.clave is null
  ) then
    raise exception 'Cada partido necesita una clave distinta';
  end if;

  if v_es_eliminacion then
    -- Los enlaces: siempre hacia un partido posterior de la lista.
    if exists (
      select 1 from privado.partidos_llave(p_datos) x
      cross join lateral (values (x.ganador), (x.perdedor)) d (clave)
      where d.clave is not null and not exists (
        select 1 from privado.partidos_llave(p_datos) t
        where t.clave = d.clave and t.orden > x.orden)
    ) then
      raise exception 'Un partido solo puede pasar a uno posterior';
    end if;
    -- Cada lado recibe a un solo equipo: de una semilla o de un partido.
    if exists (
      select 1 from (
        select x.ganador, x.lado_ganador from privado.partidos_llave(p_datos) x
        where x.ganador is not null
        union all
        select x.perdedor, x.lado_perdedor from privado.partidos_llave(p_datos) x
        where x.perdedor is not null
        union all
        select x.clave, 'a' from privado.partidos_llave(p_datos) x where x.a is not null
        union all
        select x.clave, 'b' from privado.partidos_llave(p_datos) x where x.b is not null
      ) l (clave, lado)
      group by l.clave, l.lado having count(*) > 1
    ) then
      raise exception 'Un lado no puede recibir a dos equipos';
    end if;
    -- Cada semilla aparece en un solo partido.
    if (
      select count(*) filter (where s.veces <> 1) > 0 or count(*) <> v_inscritos
      from (
        select l.semilla, count(*) as veces
        from privado.partidos_llave(p_datos) x
        cross join lateral (values (x.a), (x.b)) l (semilla)
        where l.semilla is not null
        group by l.semilla
      ) s
      where s.semilla between 1 and v_inscritos
    ) or exists (
      select 1 from privado.partidos_llave(p_datos) x
      where x.a not between 1 and v_inscritos or x.b not between 1 and v_inscritos
    ) then
      raise exception 'Cada equipo empieza en un solo partido';
    end if;
  else
    if exists (
      select 1 from privado.partidos_llave(p_datos) x
      where x.ganador is not null or x.perdedor is not null
    ) then
      raise exception 'En round robin no hay enlaces';
    end if;
    if exists (
      select 1 from jsonb_to_recordset(p_datos -> 'participantes') as pa (grupo smallint)
      where pa.grupo is null or pa.grupo not between 1 and (p_datos ->> 'grupos')::smallint
    ) then
      raise exception 'Cada equipo va en uno de los grupos';
    end if;
    -- Cada par del mismo grupo, una vez: k (k - 1) / 2 partidos por grupo.
    if exists (
      select 1
      from privado.partidos_llave(p_datos) x
      left join jsonb_to_recordset(p_datos -> 'participantes')
        as pa (semilla smallint, grupo smallint) on pa.semilla = x.a
      left join jsonb_to_recordset(p_datos -> 'participantes')
        as pb (semilla smallint, grupo smallint) on pb.semilla = x.b
      where pa.grupo is null or pb.grupo is null or x.a = x.b
        or pa.grupo <> pb.grupo or x.grupo is distinct from pa.grupo
    ) or exists (
      select 1 from privado.partidos_llave(p_datos) x
      group by x.grupo, least(x.a, x.b), greatest(x.a, x.b) having count(*) > 1
    ) or exists (
      select 1
      from jsonb_to_recordset(p_datos -> 'participantes') as pa (grupo smallint)
      group by pa.grupo
      having count(*) * (count(*) - 1) / 2 <> (
        select count(*) from privado.partidos_llave(p_datos) x
        where x.grupo = pa.grupo)
    ) then
      raise exception 'Cada par de equipos del grupo juega una vez';
    end if;
  end if;

  insert into public.etapas (torneo_id, numero, tipo, grupos, clasifican, mejor_de,
    mejor_de_final, creado_por)
  values (p_torneo.id, p_numero, p_tipo,
    case when not v_es_eliminacion then (p_datos ->> 'grupos')::smallint end,
    case when not v_es_eliminacion then (p_datos ->> 'clasifican')::smallint end,
    (p_datos ->> 'mejor_de')::smallint, (p_datos ->> 'mejor_de_final')::smallint,
    p_admin_id)
  returning * into v_etapa;

  insert into public.participantes_etapa (etapa_id, torneo_id, inscripcion_id, semilla, grupo)
  select v_etapa.id, p_torneo.id, x.inscripcion_id, x.semilla,
    case when not v_es_eliminacion then x.grupo end
  from jsonb_to_recordset(p_datos -> 'participantes')
    as x (inscripcion_id bigint, semilla smallint, grupo smallint);

  -- En eliminación, la final usa su propio mejor de.
  insert into public.partidos (etapa_id, torneo_id, llave, grupo, ronda, posicion,
    mejor_de, participante_a_id, participante_b_id)
  select v_etapa.id, p_torneo.id, x.llave, x.grupo, x.ronda, x.posicion,
    case when v_es_eliminacion and (x.ganador is null or x.llave = 'gran_final')
      then v_etapa.mejor_de_final else v_etapa.mejor_de end,
    pa.id, pb.id
  from privado.partidos_llave(p_datos) x
  left join public.participantes_etapa pa on pa.etapa_id = v_etapa.id and pa.semilla = x.a
  left join public.participantes_etapa pb on pb.etapa_id = v_etapa.id and pb.semilla = x.b
  order by x.orden;

  if v_es_eliminacion then
    with m as (
      select x.clave, p.id
      from privado.partidos_llave(p_datos) x
      join public.partidos p
        on p.etapa_id = v_etapa.id and p.llave = x.llave
        and coalesce(p.grupo, 0) = coalesce(x.grupo, 0)
        and p.ronda = x.ronda and p.posicion = x.posicion
    )
    update public.partidos p set
      siguiente_ganador_id = g.id, lado_ganador = x.lado_ganador,
      siguiente_perdedor_id = d.id, lado_perdedor = x.lado_perdedor
    from privado.partidos_llave(p_datos) x
    join m on m.clave = x.clave
    left join m g on g.clave = x.ganador
    left join m d on d.clave = x.perdedor
    where p.id = m.id;

    -- Byes: un solo equipo y nadie más por llegar a ese lado. En cadena.
    loop
      select p.* into v_partido
      from public.partidos p
      where p.etapa_id = v_etapa.id and p.estado = 'pendiente'
        and (p.participante_a_id is null) <> (p.participante_b_id is null)
        and not exists (
          select 1 from public.partidos f
          where f.etapa_id = v_etapa.id and f.estado not in ('confirmado', 'bye')
            and ((f.siguiente_ganador_id = p.id and f.lado_ganador =
                  case when p.participante_a_id is null then 'a' else 'b' end)
              or (f.siguiente_perdedor_id = p.id and f.lado_perdedor =
                  case when p.participante_a_id is null then 'a' else 'b' end)))
      order by p.id
      limit 1;
      exit when not found;

      update public.partidos p set
        estado = 'bye', ganador_id = coalesce(p.participante_a_id, p.participante_b_id)
      where p.id = v_partido.id;
      if v_partido.siguiente_ganador_id is not null then
        perform privado.llenar_lado(v_partido.siguiente_ganador_id, v_partido.lado_ganador,
          coalesce(v_partido.participante_a_id, v_partido.participante_b_id));
      end if;
    end loop;
  end if;

  -- Sin enlaces, las rondas se juegan una tras otra: empieza solo la primera.
  for v_id in
    with listos as (
      update public.partidos p set estado = 'listo', listo_en = now()
      where p.etapa_id = v_etapa.id and p.estado = 'pendiente'
        and p.participante_a_id is not null and p.participante_b_id is not null
        and (v_es_eliminacion or p.ronda = 1)
      returning p.id
    )
    select l.id from listos l order by l.id
  loop
    perform privado.avisar_partido(v_id, 'partido_listo');
  end loop;

  return v_etapa.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Iniciar: el número de grupos y los que pasan salen del torneo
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
  -- Los demás formatos llegan con sus generadores.
  if v_antes.formato not in ('eliminacion_directa', 'round_robin', 'grupos') then
    raise exception 'Este formato todavía no se puede iniciar';
  end if;
  if v_antes.formato = 'round_robin' and (p_datos ->> 'grupos') is distinct from '1' then
    raise exception 'Un round robin se juega en un solo grupo';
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
    case when v_antes.formato = 'grupos' then 'round_robin' else v_antes.formato end,
    v_datos, v_admin_id,
    array(select i.id from public.inscripciones i
      where i.torneo_id = p_torneo_id and i.estado = 'confirmada'));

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

-- ---------------------------------------------------------------------------
-- Cerrar la fase de grupos y guardar la llave con los clasificados
-- ---------------------------------------------------------------------------

-- p_datos es la llave que arma el servidor con los clasificados (D19).
create function privado.cerrar_etapa(p_etapa_id bigint, p_datos jsonb) returns void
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
  if v_etapa.tipo <> 'round_robin' or v_etapa.clasifican is null then
    raise exception 'Esta etapa no tiene una fase siguiente';
  end if;
  perform 1 from public.partidos p
  where p.etapa_id = p_etapa_id and p.estado not in ('confirmado', 'bye');
  if found then
    raise exception 'Faltan partidos por confirmar';
  end if;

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

  update public.etapas e set estado = 'finalizada' where e.id = p_etapa_id;
  perform privado.guardar_etapa(v_torneo, (v_etapa.numero + 1)::smallint,
    'eliminacion_directa', p_datos, v_admin_id, v_clasificados);

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, despues)
  values (v_admin_id, 'cerrar_etapa', 'etapas', p_etapa_id::text,
    jsonb_build_object('clasificados', v_clasificados));
end;
$$;

-- ---------------------------------------------------------------------------
-- Finalizar: los que se quedaron en grupos van después de los de la llave
-- ---------------------------------------------------------------------------

-- Lugares: en eliminación directa, por la ronda en que se perdió; en round
-- robin, por la posición. Con grupos, el que quedó en la posición p de su
-- grupo va después de todos los de la llave, y los p-ésimos de cada grupo
-- comparten lugar.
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
  where p.torneo_id = p_torneo_id and p.estado not in ('confirmado', 'bye');
  if found then
    raise exception 'Faltan partidos por confirmar';
  end if;
  select e.* into v_etapa from public.etapas e
  where e.torneo_id = p_torneo_id order by e.numero desc limit 1;

  if v_etapa.tipo = 'eliminacion_directa' then
    update public.inscripciones i set lugar = l.lugar
    from (
      select pe.inscripcion_id,
        coalesce((
          select count(*)::smallint + 1 from public.partidos r
          where r.etapa_id = v_etapa.id and r.llave = d.llave and r.ronda = d.ronda
        ), 1::smallint) as lugar
      from public.participantes_etapa pe
      left join lateral (
        select p.llave, p.ronda from public.partidos p
        where p.etapa_id = v_etapa.id and p.estado = 'confirmado'
          and pe.id in (p.participante_a_id, p.participante_b_id) and p.ganador_id <> pe.id
      ) d on true
      where pe.etapa_id = v_etapa.id
    ) l
    where i.id = l.inscripcion_id;

    update public.inscripciones i
    set lugar = (
      select count(*) from public.participantes_etapa f where f.etapa_id = v_etapa.id
    ) + (c.posicion - e.clasifican - 1) * e.grupos + 1
    from public.clasificaciones c
    join public.etapas e on e.id = c.etapa_id
    join public.participantes_etapa pe on pe.id = c.participante_id
    where e.torneo_id = p_torneo_id and e.numero < v_etapa.numero
      and c.posicion > e.clasifican and i.id = pe.inscripcion_id;
  elsif v_etapa.tipo = 'round_robin' and v_etapa.grupos = 1 then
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

-- ---------------------------------------------------------------------------
-- Puerta de la API y permisos (D10, D13)
-- ---------------------------------------------------------------------------

create function public.cerrar_etapa(p_etapa_id bigint, p_datos jsonb) returns void
language sql security invoker set search_path = ''
as $$ select privado.cerrar_etapa(p_etapa_id, p_datos); $$;

revoke execute on function
  privado.guardar_etapa(public.torneos, smallint, text, jsonb, uuid, bigint[]),
  privado.cerrar_etapa(bigint, jsonb),
  public.cerrar_etapa(bigint, jsonb)
from public, anon, authenticated, service_role;
grant execute on function
  privado.cerrar_etapa(bigint, jsonb),
  public.cerrar_etapa(bigint, jsonb)
to authenticated;
