-- Fase 4, quinta parte: suizo. Se genera una ronda a la vez; el que descansa
-- gana y se desempata por Buchholz (D19, D22, D23).

-- ---------------------------------------------------------------------------
-- Posiciones: ahora también suizo. Se reemplaza la vista con las mismas
-- columnas y Buchholz al final. Un descanso cuenta como victoria sin rival.
-- Orden: victorias; en suizo, Buchholz, diferencia de juegos y
-- enfrentamiento directo; en round robin, enfrentamiento directo y
-- diferencia; al final, el orden del admin.
-- ---------------------------------------------------------------------------

create or replace view public.clasificaciones with (security_invoker = true) as
with juegos as (
  select p.etapa_id, pe.id as participante_id, p.id as partido_id,
    (p.ganador_id = pe.id) as gano,
    case when pe.id = p.participante_a_id then p.participante_b_id
      else p.participante_a_id end as rival_id,
    case when p.estado = 'bye' then 0
      when p.por_ausencia then
        case when p.ganador_id = pe.id then p.mejor_de / 2 + 1 else 0 end
      when pe.id = p.participante_a_id then p.juegos_a else p.juegos_b end as favor,
    case when p.estado = 'bye' then 0
      when p.por_ausencia then
        case when p.ganador_id = pe.id then 0 else p.mejor_de / 2 + 1 end
      when pe.id = p.participante_a_id then p.juegos_b else p.juegos_a end as contra
  from public.partidos p
  join public.participantes_etapa pe
    on pe.etapa_id = p.etapa_id and pe.id in (p.participante_a_id, p.participante_b_id)
  where p.estado in ('confirmado', 'bye')
),
totales as (
  select pe.etapa_id, e.tipo, pe.id as participante_id, pe.grupo, pe.desempate,
    count(j.partido_id) as jugados,
    count(j.partido_id) filter (where j.gano) as ganados,
    count(j.partido_id) filter (where not j.gano) as perdidos,
    coalesce(sum(j.favor), 0) as juegos_favor,
    coalesce(sum(j.contra), 0) as juegos_contra
  from public.participantes_etapa pe
  join public.etapas e on e.id = pe.etapa_id and e.tipo in ('round_robin', 'suizo')
  left join juegos j on j.participante_id = pe.id
  group by pe.etapa_id, e.tipo, pe.id, pe.grupo, pe.desempate
),
directos as (
  -- Victorias contra los que tienen los mismos puntos en el grupo.
  select t.participante_id, count(j.partido_id) as ganados_directos
  from totales t
  left join juegos j on j.participante_id = t.participante_id and j.gano
    and j.rival_id in (
      select o.participante_id from totales o
      where o.etapa_id = t.etapa_id and o.grupo is not distinct from t.grupo
        and o.ganados = t.ganados)
  group by t.participante_id
),
buchholz as (
  -- Suma de las victorias de cada rival enfrentado.
  select t.participante_id, coalesce(sum(r.ganados), 0)::bigint as buchholz
  from totales t
  left join juegos j on j.participante_id = t.participante_id and j.rival_id is not null
  left join totales r on r.participante_id = j.rival_id
  group by t.participante_id
)
select t.etapa_id, t.participante_id, t.grupo, t.jugados, t.ganados, t.perdidos,
  t.juegos_favor, t.juegos_contra, t.ganados as puntos,
  rank() over (
    partition by t.etapa_id, t.grupo
    order by t.ganados desc,
      case when t.tipo = 'suizo' then b.buchholz end desc nulls last,
      case when t.tipo = 'round_robin' then d.ganados_directos end desc nulls last,
      t.juegos_favor - t.juegos_contra desc,
      case when t.tipo = 'suizo' then d.ganados_directos end desc nulls last,
      t.desempate asc nulls last
  ) as posicion,
  b.buchholz
from totales t
join directos d on d.participante_id = t.participante_id
join buchholz b on b.participante_id = t.participante_id;

-- ---------------------------------------------------------------------------
-- Auxiliar interna: una ronda suiza bien formada
-- ---------------------------------------------------------------------------

-- p_datos.partidos con semillas; b nulo es el descanso. Con p_etapa_id, además
-- revisa contra las rondas ya jugadas: sin revanchas ni dos descansos.
create function privado.validar_ronda_suizo(
  p_etapa_id bigint, p_equipos integer, p_datos jsonb
) returns void
language plpgsql stable set search_path = '' as $$
begin
  if exists (
    select 1 from privado.partidos_llave(p_datos) x
    where x.ganador is not null or x.perdedor is not null or x.a is null
  ) then
    raise exception 'Cada equipo juega una vez por ronda';
  end if;
  if (
    select count(*) <> p_equipos or count(distinct s.semilla) <> count(*)
      or min(s.semilla) <> 1 or max(s.semilla) <> p_equipos
    from privado.partidos_llave(p_datos) x
    cross join lateral (values (x.a), (x.b)) s (semilla)
    where s.semilla is not null
  ) then
    raise exception 'Cada equipo juega una vez por ronda';
  end if;
  if (
    select count(*) filter (where x.b is null) <> p_equipos % 2
    from privado.partidos_llave(p_datos) x
  ) then
    raise exception 'Solo descansa un equipo por ronda, y solo si son impares';
  end if;
  if p_etapa_id is null then
    return;
  end if;

  if exists (
    select 1
    from privado.partidos_llave(p_datos) x
    join public.participantes_etapa a on a.etapa_id = p_etapa_id and a.semilla = x.a
    join public.participantes_etapa b on b.etapa_id = p_etapa_id and b.semilla = x.b
    join public.partidos p on p.etapa_id = p_etapa_id
      and a.id in (p.participante_a_id, p.participante_b_id)
      and b.id in (p.participante_a_id, p.participante_b_id)
  ) then
    raise exception 'Un cruce no se puede repetir';
  end if;
  if exists (
    select 1
    from privado.partidos_llave(p_datos) x
    join public.participantes_etapa a on a.etapa_id = p_etapa_id and a.semilla = x.a
    join public.partidos p on p.etapa_id = p_etapa_id and p.estado = 'bye'
      and p.participante_a_id = a.id
    where x.b is null
  ) then
    raise exception 'Un equipo no puede descansar dos veces';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Generar la siguiente ronda: la arma el servidor y la valida la base (D19)
-- ---------------------------------------------------------------------------

create function privado.generar_ronda(p_etapa_id bigint, p_datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_etapa public.etapas;
  v_ronda smallint;
  v_id bigint;
begin
  select e.* into v_etapa from public.etapas e where e.id = p_etapa_id;
  if not found then
    raise exception 'La etapa no existe';
  end if;
  if (privado.bloquear_torneo(v_etapa.torneo_id)).estado <> 'en_curso'
    or v_etapa.estado <> 'en_curso'
  then
    raise exception 'La etapa no está en curso';
  end if;
  if v_etapa.tipo <> 'suizo' then
    raise exception 'Solo un suizo genera rondas';
  end if;
  perform 1 from public.partidos p
  where p.etapa_id = p_etapa_id and p.estado not in ('confirmado', 'bye');
  if found then
    raise exception 'Faltan partidos por confirmar';
  end if;
  select coalesce(max(p.ronda), 0) + 1 into v_ronda
  from public.partidos p where p.etapa_id = p_etapa_id;
  if v_ronda > v_etapa.rondas then
    raise exception 'El suizo ya jugó todas sus rondas';
  end if;

  perform privado.validar_ronda_suizo(p_etapa_id,
    (select count(*)::integer from public.participantes_etapa pe where pe.etapa_id = p_etapa_id),
    p_datos);

  insert into public.partidos (etapa_id, torneo_id, ronda, posicion, mejor_de,
    participante_a_id, participante_b_id, estado, ganador_id, listo_en)
  select p_etapa_id, v_etapa.torneo_id, v_ronda, x.orden, v_etapa.mejor_de, a.id, b.id,
    case when b.id is null then 'bye' else 'listo' end,
    case when b.id is null then a.id end,
    case when b.id is not null then now() end
  from privado.partidos_llave(p_datos) x
  join public.participantes_etapa a on a.etapa_id = p_etapa_id and a.semilla = x.a
  left join public.participantes_etapa b on b.etapa_id = p_etapa_id and b.semilla = x.b
  order by x.orden;

  for v_id in
    select p.id from public.partidos p
    where p.etapa_id = p_etapa_id and p.ronda = v_ronda and p.estado = 'listo'
    order by p.id
  loop
    perform privado.avisar_partido(v_id, 'partido_listo');
  end loop;

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, despues)
  values (v_admin_id, 'generar_ronda', 'etapas', p_etapa_id::text,
    jsonb_build_object('ronda', v_ronda));
end;
$$;

-- ---------------------------------------------------------------------------
-- Guardar, iniciar y finalizar. create or replace conserva permisos.
-- ---------------------------------------------------------------------------

create or replace function privado.guardar_etapa(
  p_torneo public.torneos, p_numero smallint, p_tipo text, p_datos jsonb,
  p_admin_id uuid, p_inscripciones bigint[]
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_etapa public.etapas;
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
  elsif p_tipo = 'suizo' then
    -- Solo la primera ronda; las demás las genera generar_ronda.
    perform privado.validar_ronda_suizo(null, v_inscritos, p_datos);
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

  insert into public.etapas (torneo_id, numero, tipo, grupos, clasifican, rondas, mejor_de,
    mejor_de_final, gran_final_reinicio, creado_por)
  values (p_torneo.id, p_numero, p_tipo,
    case when p_tipo = 'round_robin' then (p_datos ->> 'grupos')::smallint end,
    case when p_tipo = 'round_robin' then (p_datos ->> 'clasifican')::smallint end,
    case when p_tipo = 'suizo' then (p_datos ->> 'rondas')::smallint end,
    (p_datos ->> 'mejor_de')::smallint, (p_datos ->> 'mejor_de_final')::smallint,
    case when p_tipo = 'doble_eliminacion'
      then (p_datos ->> 'gran_final_reinicio')::boolean end,
    p_admin_id)
  returning * into v_etapa;

  insert into public.participantes_etapa (etapa_id, torneo_id, inscripcion_id, semilla, grupo)
  select v_etapa.id, p_torneo.id, x.inscripcion_id, x.semilla,
    case when p_tipo = 'round_robin' then x.grupo end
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

    perform privado.resolver_vacios(v_etapa.id);
  end if;

  -- En suizo, el que descansa gana la ronda.
  update public.partidos p set estado = 'bye', ganador_id = p.participante_a_id
  where p.etapa_id = v_etapa.id and p_tipo = 'suizo' and p.participante_b_id is null;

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
  if v_antes.formato not in (
    'eliminacion_directa', 'doble_eliminacion', 'round_robin', 'grupos', 'suizo'
  ) then
    raise exception 'Este formato todavía no se puede iniciar';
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

-- ---------------------------------------------------------------------------
-- Puerta de la API y permisos (D10, D13)
-- ---------------------------------------------------------------------------

create function public.generar_ronda(p_etapa_id bigint, p_datos jsonb) returns void
language sql security invoker set search_path = ''
as $$ select privado.generar_ronda(p_etapa_id, p_datos); $$;

revoke all on public.clasificaciones from public, anon, authenticated, service_role;
grant select on public.clasificaciones to anon, authenticated, service_role;

revoke execute on function
  privado.validar_ronda_suizo(bigint, integer, jsonb),
  privado.generar_ronda(bigint, jsonb),
  public.generar_ronda(bigint, jsonb)
from public, anon, authenticated, service_role;
grant execute on function
  privado.generar_ronda(bigint, jsonb),
  public.generar_ronda(bigint, jsonb)
to authenticated;
