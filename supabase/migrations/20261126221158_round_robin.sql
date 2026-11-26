-- Fase 4, segunda parte: round robin de un grupo, posiciones y desempate.
-- El porqué de cada decisión está en docs/modelo-base-datos.md (D20 a D22).

-- El orden que fija un admin cuando el empate sigue [S37].
alter table public.participantes_etapa
  add column desempate smallint,
  add constraint participantes_etapa_desempate_ck check (desempate >= 1);

-- ---------------------------------------------------------------------------
-- Posiciones (D22): una vista, porque anónimo no ejecuta funciones y la tabla
-- es pública. security_invoker aplica la RLS de quien consulta.
-- Victoria = 1 punto. Desempate: enfrentamiento directo entre los empatados,
-- diferencia de juegos y, al final, el orden del admin. Un W.O. cuenta como
-- ganar la mayoría del mejor de sin perder juegos. Empates sin resolver
-- comparten posición.
-- ---------------------------------------------------------------------------

create view public.clasificaciones with (security_invoker = true) as
with juegos as (
  select p.etapa_id, pe.id as participante_id, p.id as partido_id,
    (p.ganador_id = pe.id) as gano,
    case when pe.id = p.participante_a_id then p.participante_b_id
      else p.participante_a_id end as rival_id,
    case when p.por_ausencia then
      case when p.ganador_id = pe.id then p.mejor_de / 2 + 1 else 0 end
      when pe.id = p.participante_a_id then p.juegos_a else p.juegos_b end as favor,
    case when p.por_ausencia then
      case when p.ganador_id = pe.id then 0 else p.mejor_de / 2 + 1 end
      when pe.id = p.participante_a_id then p.juegos_b else p.juegos_a end as contra
  from public.partidos p
  join public.participantes_etapa pe
    on pe.etapa_id = p.etapa_id and pe.id in (p.participante_a_id, p.participante_b_id)
  where p.estado = 'confirmado'
),
totales as (
  select pe.etapa_id, pe.id as participante_id, pe.grupo, pe.desempate,
    count(j.partido_id) as jugados,
    count(j.partido_id) filter (where j.gano) as ganados,
    count(j.partido_id) filter (where not j.gano) as perdidos,
    coalesce(sum(j.favor), 0) as juegos_favor,
    coalesce(sum(j.contra), 0) as juegos_contra
  from public.participantes_etapa pe
  join public.etapas e on e.id = pe.etapa_id and e.tipo = 'round_robin'
  left join juegos j on j.participante_id = pe.id
  group by pe.etapa_id, pe.id, pe.grupo, pe.desempate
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
)
select t.etapa_id, t.participante_id, t.grupo, t.jugados, t.ganados, t.perdidos,
  t.juegos_favor, t.juegos_contra, t.ganados as puntos,
  rank() over (
    partition by t.etapa_id, t.grupo
    order by t.ganados desc, d.ganados_directos desc,
      t.juegos_favor - t.juegos_contra desc, t.desempate asc nulls last
  ) as posicion
from totales t
join directos d on d.participante_id = t.participante_id;

-- ---------------------------------------------------------------------------
-- Guardar una etapa: ahora también round robin (D19)
-- ---------------------------------------------------------------------------

create or replace function privado.guardar_etapa(
  p_torneo public.torneos, p_numero smallint, p_tipo text, p_datos jsonb,
  p_admin_id uuid
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_etapa public.etapas;
  v_partido public.partidos;
  v_id bigint;
  v_inscritos integer;
  v_es_eliminacion boolean := p_tipo in ('eliminacion_directa', 'doble_eliminacion');
begin
  -- La siembra: cada inscripción confirmada, una vez, con semillas de 1 a n.
  select count(*) into v_inscritos from public.inscripciones i
  where i.torneo_id = p_torneo.id and i.estado = 'confirmada';
  if (
    select count(*) <> v_inscritos
      or count(distinct x.inscripcion_id) <> count(*)
      or count(i.id) <> count(*)
    from jsonb_to_recordset(coalesce(p_datos -> 'participantes', '[]'))
      as x (inscripcion_id bigint, semilla smallint)
    left join public.inscripciones i
      on i.id = x.inscripcion_id and i.torneo_id = p_torneo.id and i.estado = 'confirmada'
  ) then
    raise exception 'La siembra debe incluir a cada equipo inscrito una vez';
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

  insert into public.etapas (torneo_id, numero, tipo, grupos, mejor_de, mejor_de_final,
    creado_por)
  values (p_torneo.id, p_numero, p_tipo,
    case when not v_es_eliminacion then (p_datos ->> 'grupos')::smallint end,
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
-- Confirmar: además, abre la siguiente ronda de una etapa sin enlaces
-- ---------------------------------------------------------------------------

create or replace function privado.confirmar_partido(
  p_partido_id bigint, p_ganador_id bigint, p_juegos_a smallint, p_juegos_b smallint,
  p_por_ausencia boolean, p_admin_id uuid
) returns void
language plpgsql set search_path = '' as $$
declare
  v_partido public.partidos;
  v_id bigint;
begin
  update public.partidos p set
    estado = 'confirmado', motivo_revision = null, ganador_id = p_ganador_id,
    juegos_a = p_juegos_a, juegos_b = p_juegos_b, por_ausencia = p_por_ausencia,
    confirmado_en = now(), confirmado_por = p_admin_id
  where p.id = p_partido_id
  returning p.* into v_partido;

  update public.notificaciones n set leida_en = now()
  where n.partido_id = p_partido_id and n.leida_en is null
    and n.tipo in ('resultado_reportado', 'partido_en_revision');

  perform 1 from public.partidos p
  where p.id in (v_partido.siguiente_ganador_id, v_partido.siguiente_perdedor_id)
  order by p.id
  for update;
  if v_partido.siguiente_ganador_id is not null then
    perform privado.llenar_lado(
      v_partido.siguiente_ganador_id, v_partido.lado_ganador, p_ganador_id);
  end if;
  if v_partido.siguiente_perdedor_id is not null then
    perform privado.llenar_lado(
      v_partido.siguiente_perdedor_id, v_partido.lado_perdedor,
      case when p_ganador_id = v_partido.participante_a_id
        then v_partido.participante_b_id else v_partido.participante_a_id end);
  end if;

  -- El torneo está bloqueado, así que dos confirmaciones no abren la ronda dos veces.
  if exists (
    select 1 from public.etapas e
    where e.id = v_partido.etapa_id and e.tipo in ('round_robin', 'suizo')
  ) and not exists (
    select 1 from public.partidos p
    where p.etapa_id = v_partido.etapa_id and p.ronda = v_partido.ronda
      and p.estado not in ('confirmado', 'bye')
  ) then
    for v_id in
      with listos as (
        update public.partidos p set estado = 'listo', listo_en = now()
        where p.etapa_id = v_partido.etapa_id and p.ronda = v_partido.ronda + 1
          and p.estado = 'pendiente'
          and p.participante_a_id is not null and p.participante_b_id is not null
        returning p.id
      )
      select l.id from listos l order by l.id
    loop
      perform privado.avisar_partido(v_id, 'partido_listo');
    end loop;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Desempate de un admin [S37]
-- ---------------------------------------------------------------------------

-- p_participantes en el orden que decide el admin, del mejor al peor.
create function privado.desempatar_etapa(
  p_etapa_id bigint, p_participantes bigint[], p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_etapa public.etapas;
  v_antes jsonb;
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  select e.* into v_etapa from public.etapas e where e.id = p_etapa_id;
  if not found then
    raise exception 'La etapa no existe';
  end if;
  if (privado.bloquear_torneo(v_etapa.torneo_id)).estado <> 'en_curso' then
    raise exception 'El torneo no está en curso';
  end if;
  if cardinality(p_participantes) < 2 or (
    select count(distinct pe.id) <> cardinality(p_participantes)
      or count(distinct pe.grupo) > 1
    from unnest(p_participantes) x (id)
    left join public.participantes_etapa pe on pe.id = x.id and pe.etapa_id = p_etapa_id
  ) or exists (
    select 1 from unnest(p_participantes) x (id)
    where not exists (
      select 1 from public.participantes_etapa pe
      where pe.id = x.id and pe.etapa_id = p_etapa_id)
  ) then
    raise exception 'Los equipos deben ser del mismo grupo de la etapa';
  end if;

  select jsonb_agg(jsonb_build_object('participante_id', pe.id, 'desempate', pe.desempate))
  into v_antes
  from public.participantes_etapa pe where pe.id = any (p_participantes);

  update public.participantes_etapa pe set desempate = x.orden
  from unnest(p_participantes) with ordinality as x (id, orden)
  where pe.id = x.id;

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, despues, motivo)
  values (v_admin_id, 'desempatar_etapa', 'etapas', p_etapa_id::text, v_antes,
    to_jsonb(p_participantes), btrim(p_motivo));
end;
$$;

-- ---------------------------------------------------------------------------
-- Iniciar y finalizar: ahora también round robin
-- ---------------------------------------------------------------------------

create or replace function privado.iniciar_torneo(p_torneo_id bigint, p_datos jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_despues public.torneos;
begin
  if v_antes.estado <> 'publicado' then
    raise exception 'El torneo no está publicado';
  end if;
  if now() < v_antes.inscripcion_cierra_en then
    raise exception 'Las inscripciones siguen abiertas';
  end if;
  if privado.contar_inscritos(p_torneo_id) < v_antes.minimo_equipos then
    raise exception 'No se alcanzó el mínimo de equipos';
  end if;
  -- Los demás formatos llegan con sus generadores.
  if v_antes.formato not in ('eliminacion_directa', 'round_robin') then
    raise exception 'Este formato todavía no se puede iniciar';
  end if;
  -- Un round robin es un solo grupo.
  if v_antes.formato = 'round_robin' and (p_datos ->> 'grupos') is distinct from '1' then
    raise exception 'Un round robin se juega en un solo grupo';
  end if;

  update public.torneos t set estado = 'en_curso'
  where t.id = p_torneo_id
  returning t.* into v_despues;
  perform privado.guardar_etapa(v_despues, 1::smallint, v_antes.formato, p_datos, v_admin_id);
  perform privado.auditar_torneo(
    v_admin_id, 'iniciar_torneo', p_torneo_id, v_antes, v_despues, null);
end;
$$;

-- Lugares: en eliminación directa, por la ronda en que se perdió; en round
-- robin, por la posición. Un empate en un lugar con premio lo rompe un admin.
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

create function public.desempatar_etapa(
  p_etapa_id bigint, p_participantes bigint[], p_motivo text
) returns void
language sql security invoker set search_path = ''
as $$ select privado.desempatar_etapa(p_etapa_id, p_participantes, p_motivo); $$;

revoke all on public.clasificaciones from public, anon, authenticated, service_role;
grant select on public.clasificaciones to anon, authenticated, service_role;

revoke execute on function
  privado.desempatar_etapa(bigint, bigint[], text),
  public.desempatar_etapa(bigint, bigint[], text)
from public, anon, authenticated, service_role;
grant execute on function
  privado.desempatar_etapa(bigint, bigint[], text),
  public.desempatar_etapa(bigint, bigint[], text)
to authenticated;
