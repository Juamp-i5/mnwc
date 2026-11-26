-- Fase 4, primera parte: etapas, partidos, reportes y revisión de un admin.
-- Por ahora solo se inician y finalizan torneos de eliminación directa.
-- El porqué de cada decisión está en docs/modelo-base-datos.md (D19 a D23).

-- ---------------------------------------------------------------------------
-- Torneos: configuración de grupos y lugar final
-- ---------------------------------------------------------------------------

alter table public.torneos
  add column equipos_por_grupo smallint,
  add column clasifican_por_grupo smallint;

-- Un torneo de grupos guardado antes de esta migración recibe la propuesta [S38].
update public.torneos set equipos_por_grupo = 4, clasifican_por_grupo = 2
where formato = 'grupos';

-- coalesce: un CHECK que da nulo se acepta.
alter table public.torneos add constraint torneos_grupos_ck check (coalesce(
  case when formato = 'grupos' then
    equipos_por_grupo between 3 and 16
    and clasifican_por_grupo >= 1 and clasifican_por_grupo < equipos_por_grupo
  else equipos_por_grupo is null and clasifican_por_grupo is null end, false));

alter table public.inscripciones
  add column lugar smallint,
  add constraint inscripciones_lugar_ck check (lugar >= 1);

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.etapas (
  id bigint generated always as identity primary key,
  torneo_id bigint not null references public.torneos (id),
  numero smallint not null,
  tipo text not null,
  grupos smallint,
  clasifican smallint,
  rondas smallint,
  mejor_de smallint not null,
  mejor_de_final smallint not null,
  gran_final_reinicio boolean,
  estado text not null default 'en_curso',
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint etapas_numero_uk unique (torneo_id, numero),
  constraint etapas_id_torneo_uk unique (id, torneo_id),
  constraint etapas_numero_ck check (numero >= 1),
  constraint etapas_tipo_ck check (tipo in (
    'eliminacion_directa', 'doble_eliminacion', 'round_robin', 'suizo')),
  constraint etapas_mejor_de_ck check (mejor_de in (1, 3, 5) and mejor_de_final in (1, 3, 5)),
  constraint etapas_round_robin_ck check (
    (tipo = 'round_robin') = (grupos is not null)
    and (clasifican is null or tipo = 'round_robin')
    and grupos >= 1 and clasifican >= 1),
  constraint etapas_suizo_ck check ((tipo = 'suizo') = (rondas is not null) and rondas >= 1),
  constraint etapas_reinicio_ck
    check ((tipo = 'doble_eliminacion') = (gran_final_reinicio is not null)),
  constraint etapas_estado_ck check (estado in ('pendiente', 'en_curso', 'finalizada'))
);
create index etapas_creado_por_ix on public.etapas (creado_por);

create trigger etapas_actualizado_en before update on public.etapas
  for each row execute function privado.fijar_actualizado_en();

-- La siembra. Sin creado_por: lo tiene la etapa.
create table public.participantes_etapa (
  id bigint generated always as identity primary key,
  etapa_id bigint not null,
  torneo_id bigint not null,
  inscripcion_id bigint not null,
  semilla smallint not null,
  grupo smallint,
  creado_en timestamptz not null default now(),
  constraint participantes_etapa_etapa_fk
    foreign key (etapa_id, torneo_id) references public.etapas (id, torneo_id),
  constraint participantes_etapa_inscripcion_fk
    foreign key (inscripcion_id, torneo_id) references public.inscripciones (id, torneo_id),
  constraint participantes_etapa_inscripcion_uk unique (etapa_id, inscripcion_id),
  constraint participantes_etapa_semilla_uk unique (etapa_id, semilla),
  -- Para las FK compuestas de partidos.
  constraint participantes_etapa_id_etapa_uk unique (id, etapa_id),
  constraint participantes_etapa_semilla_ck check (semilla >= 1),
  constraint participantes_etapa_grupo_ck check (grupo >= 1)
);
create index participantes_etapa_etapa_ix on public.participantes_etapa (etapa_id, torneo_id);
create index participantes_etapa_inscripcion_ix
  on public.participantes_etapa (inscripcion_id, torneo_id);

-- Cada partido apunta al partido y lado donde pasan el ganador y el perdedor (D20).
create table public.partidos (
  id bigint generated always as identity primary key,
  etapa_id bigint not null,
  torneo_id bigint not null,
  llave text not null default 'principal',
  grupo smallint,
  ronda smallint not null,
  posicion smallint not null,
  mejor_de smallint not null,
  participante_a_id bigint,
  participante_b_id bigint,
  siguiente_ganador_id bigint references public.partidos (id),
  lado_ganador text,
  siguiente_perdedor_id bigint references public.partidos (id),
  lado_perdedor text,
  estado text not null default 'pendiente',
  listo_en timestamptz,
  motivo_revision text,
  ganador_id bigint,
  juegos_a smallint,
  juegos_b smallint,
  por_ausencia boolean not null default false,
  confirmado_en timestamptz,
  -- Nulo si lo confirmaron los dos reportes.
  confirmado_por uuid references public.perfiles (id),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint partidos_etapa_fk
    foreign key (etapa_id, torneo_id) references public.etapas (id, torneo_id),
  constraint partidos_participante_a_fk foreign key (participante_a_id, etapa_id)
    references public.participantes_etapa (id, etapa_id),
  constraint partidos_participante_b_fk foreign key (participante_b_id, etapa_id)
    references public.participantes_etapa (id, etapa_id),
  constraint partidos_ganador_fk foreign key (ganador_id, etapa_id)
    references public.participantes_etapa (id, etapa_id),
  constraint partidos_llave_ck check (llave in ('principal', 'perdedores', 'gran_final')),
  constraint partidos_posicion_ck check (ronda >= 1 and posicion >= 1 and grupo >= 1),
  constraint partidos_mejor_de_ck check (mejor_de in (1, 3, 5)),
  constraint partidos_rivales_ck check (participante_a_id <> participante_b_id),
  constraint partidos_siguiente_ck check (
    (siguiente_ganador_id is null) = (lado_ganador is null)
    and (siguiente_perdedor_id is null) = (lado_perdedor is null)
    and lado_ganador in ('a', 'b') and lado_perdedor in ('a', 'b')
    and siguiente_ganador_id <> id and siguiente_perdedor_id <> id),
  constraint partidos_estado_ck
    check (estado in ('pendiente', 'listo', 'en_revision', 'confirmado', 'bye')),
  constraint partidos_listo_ck check (
    estado not in ('listo', 'en_revision', 'confirmado')
    or (participante_a_id is not null and participante_b_id is not null
      and listo_en is not null)),
  constraint partidos_revision_ck check (
    (estado = 'en_revision') = (motivo_revision is not null)
    and motivo_revision in ('reportes_distintos', 'sin_reporte')),
  constraint partidos_ganador_ck check (
    (estado in ('confirmado', 'bye')) = (ganador_id is not null)
    and (ganador_id is null
      or coalesce(ganador_id = participante_a_id, false)
      or coalesce(ganador_id = participante_b_id, false))),
  constraint partidos_confirmado_ck check (
    (estado = 'confirmado') = (confirmado_en is not null)
    and (confirmado_por is null or estado = 'confirmado')
    and (not por_ausencia or estado = 'confirmado')),
  -- El ganador llega a la mayoría del mejor de; por ausencia no hay juegos.
  constraint partidos_juegos_ck check (coalesce(
    case when estado = 'confirmado' and not por_ausencia then
      greatest(juegos_a, juegos_b) = mejor_de / 2 + 1
      and least(juegos_a, juegos_b) >= 0
      and (ganador_id = participante_a_id) = (juegos_a > juegos_b)
    else juegos_a is null and juegos_b is null end, false))
);
create unique index partidos_posicion_uk
  on public.partidos (etapa_id, llave, coalesce(grupo, 0), ronda, posicion);
create index partidos_etapa_ix on public.partidos (etapa_id, torneo_id);
create index partidos_participante_a_ix on public.partidos (participante_a_id, etapa_id);
create index partidos_participante_b_ix on public.partidos (participante_b_id, etapa_id);
create index partidos_ganador_ix on public.partidos (ganador_id, etapa_id);
create index partidos_siguiente_ganador_ix on public.partidos (siguiente_ganador_id);
create index partidos_siguiente_perdedor_ix on public.partidos (siguiente_perdedor_id);
create index partidos_confirmado_por_ix on public.partidos (confirmado_por);
-- La tarea de plazos y la lista de revisiones.
create index partidos_pendientes_ix
  on public.partidos (estado, listo_en) where estado in ('listo', 'en_revision');

create trigger partidos_actualizado_en before update on public.partidos
  for each row execute function privado.fijar_actualizado_en();

-- Historial: no se edita ni se borra.
create table public.reportes_partido (
  id bigint generated always as identity primary key,
  partido_id bigint not null references public.partidos (id),
  participante_id bigint not null references public.participantes_etapa (id),
  reportado_por uuid not null references public.perfiles (id),
  ganador_id bigint not null references public.participantes_etapa (id),
  juegos_a smallint,
  juegos_b smallint,
  por_ausencia boolean not null default false,
  captura_ruta text,
  creado_en timestamptz not null default now(),
  constraint reportes_partido_lado_uk unique (partido_id, participante_id),
  constraint reportes_partido_juegos_ck check (
    por_ausencia = (juegos_a is null) and (juegos_a is null) = (juegos_b is null)),
  -- Carpeta del partido en el bucket privado capturas.
  constraint reportes_partido_captura_ck check (
    captura_ruta ~ ('^' || partido_id::text
      || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$'))
);
create index reportes_partido_participante_ix on public.reportes_partido (participante_id);
create index reportes_partido_ganador_ix on public.reportes_partido (ganador_id);
create index reportes_partido_reportado_por_ix on public.reportes_partido (reportado_por);

create trigger reportes_partido_solo_insertar
  before update or delete or truncate on public.reportes_partido
  for each statement execute function privado.impedir_cambios();

alter table public.notificaciones
  add column partido_id bigint references public.partidos (id),
  drop constraint notificaciones_tipo_ck,
  drop constraint notificaciones_datos_ck,
  add constraint notificaciones_tipo_ck check (tipo in (
    'riot_vinculada', 'riot_fallida', 'invitacion_equipo', 'inscripcion_torneo',
    'scrim_tomada', 'scrim_confirmada', 'scrim_rechazada', 'scrim_cancelada',
    'partido_listo', 'resultado_reportado', 'partido_en_revision', 'partido_resuelto')),
  add constraint notificaciones_datos_ck check (
    (tipo = 'invitacion_equipo') = (invitacion_id is not null)
    and (tipo in ('riot_vinculada', 'riot_fallida')) = (riot_id is not null)
    and (tipo = 'inscripcion_torneo') = (inscripcion_jugador_id is not null)
    and (tipo like 'scrim\_%') = (scrim_id is not null)
    and (tipo like 'partido\_%' or tipo = 'resultado_reportado') = (partido_id is not null)
  );
create index notificaciones_partido_id_ix on public.notificaciones (partido_id);

-- ---------------------------------------------------------------------------
-- Plazo de un partido (D21): el único lugar donde viven los tiempos.
-- Como recibe la fila, la API lo ofrece como columna calculada.
-- ---------------------------------------------------------------------------

create function public.reportar_antes_de(p public.partidos) returns timestamptz
language sql stable security invoker set search_path = '' as $$
  select case when p.listo_en is not null then
    greatest(p.listo_en, t.inicio_en)
      + interval '15 minutes' + p.mejor_de * interval '1 hour' + interval '10 minutes'
  end
  from public.torneos t where t.id = p.torneo_id;
$$;

-- ---------------------------------------------------------------------------
-- Para las políticas: sin parámetros y solo sobre auth.uid()
-- ---------------------------------------------------------------------------

create function privado.mis_partidos() returns setof bigint
language sql stable security definer set search_path = '' as $$
  select p.id
  from public.partidos p
  join public.participantes_etapa pe
    on pe.id in (p.participante_a_id, p.participante_b_id)
  join public.inscripciones i on i.id = pe.inscripcion_id
  where i.equipo_id in (select privado.equipos_que_capitaneo());
$$;

-- ---------------------------------------------------------------------------
-- Auxiliares internas: nadie recibe EXECUTE.
-- Orden de bloqueo: perfil propio -> torneo -> partido -> siguientes, por id.
-- ---------------------------------------------------------------------------

-- A los capitanes actuales del partido o, si es una revisión, a los admins.
create function privado.avisar_partido(
  p_partido_id bigint, p_tipo text, p_excepto uuid default null
) returns void
language sql set search_path = '' as $$
  insert into public.notificaciones (perfil_id, tipo, partido_id)
  select x.perfil_id, p_tipo, p_partido_id
  from (
    select r.perfil_id
    from privado.roles_plataforma r
    join public.perfiles pf on pf.id = r.perfil_id
    where p_tipo = 'partido_en_revision' and r.rol = 'admin'
      and r.revocado_en is null and pf.anonimizado_en is null
    union
    select privado.capitan_de(i.equipo_id)
    from public.partidos p
    join public.participantes_etapa pe
      on pe.id in (p.participante_a_id, p.participante_b_id)
    join public.inscripciones i on i.id = pe.inscripcion_id
    where p.id = p_partido_id and p_tipo <> 'partido_en_revision'
  ) x
  where x.perfil_id is not null and x.perfil_id is distinct from p_excepto;
$$;

-- El lado del partido cuyo equipo capitanea quien llama.
create function privado.lado_del_capitan(p_partido public.partidos) returns bigint
language plpgsql stable set search_path = '' as $$
declare
  v_lados bigint[];
begin
  select array_agg(pe.id) into v_lados
  from public.participantes_etapa pe
  join public.inscripciones i on i.id = pe.inscripcion_id
  where pe.id in (p_partido.participante_a_id, p_partido.participante_b_id)
    and i.equipo_id in (select privado.equipos_que_capitaneo());
  if v_lados is null then
    raise exception 'No juegas este partido' using errcode = '42501';
  end if;
  if cardinality(v_lados) > 1 then
    raise exception 'Capitaneas a los dos equipos; pide a un admin que lo resuelva';
  end if;
  return v_lados[1];
end;
$$;

create function privado.validar_marcador(
  p_partido public.partidos, p_ganador_id bigint, p_juegos_a smallint,
  p_juegos_b smallint, p_por_ausencia boolean
) returns void
language plpgsql immutable set search_path = '' as $$
declare
  v_mayoria smallint := p_partido.mejor_de / 2 + 1;
begin
  if p_ganador_id is null
    or p_ganador_id not in (p_partido.participante_a_id, p_partido.participante_b_id)
  then
    raise exception 'El ganador debe ser uno de los dos equipos';
  end if;
  if p_por_ausencia then
    if p_juegos_a is not null or p_juegos_b is not null then
      raise exception 'Por ausencia no lleva marcador';
    end if;
    return;
  end if;
  if p_juegos_a is null or p_juegos_b is null
    or greatest(p_juegos_a, p_juegos_b) <> v_mayoria
    or least(p_juegos_a, p_juegos_b) < 0
    or least(p_juegos_a, p_juegos_b) >= v_mayoria
    or (p_ganador_id = p_partido.participante_a_id) <> (p_juegos_a > p_juegos_b)
  then
    raise exception 'El marcador no corresponde al mejor de';
  end if;
end;
$$;

-- Llena un lado; si el partido queda con sus dos lados, está listo y avisa.
create function privado.llenar_lado(
  p_partido_id bigint, p_lado text, p_participante_id bigint
) returns void
language plpgsql set search_path = '' as $$
declare
  v_partido public.partidos;
begin
  update public.partidos p set
    participante_a_id = case when p_lado = 'a' then p_participante_id
      else p.participante_a_id end,
    participante_b_id = case when p_lado = 'b' then p_participante_id
      else p.participante_b_id end
  where p.id = p_partido_id
  returning p.* into v_partido;

  if v_partido.estado = 'pendiente'
    and v_partido.participante_a_id is not null
    and v_partido.participante_b_id is not null
  then
    update public.partidos p set estado = 'listo', listo_en = now()
    where p.id = p_partido_id;
    perform privado.avisar_partido(p_partido_id, 'partido_listo');
  end if;
end;
$$;

-- Requiere el partido bloqueado y el marcador validado. Pasa al ganador y al
-- perdedor a sus siguientes lados en la misma transacción (D20).
create function privado.confirmar_partido(
  p_partido_id bigint, p_ganador_id bigint, p_juegos_a smallint, p_juegos_b smallint,
  p_por_ausencia boolean, p_admin_id uuid
) returns void
language plpgsql set search_path = '' as $$
declare
  v_partido public.partidos;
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
end;
$$;

-- Los partidos de p_datos, en el orden en que llegan. clave identifica a cada
-- uno; a y b son semillas; ganador y perdedor, la clave del siguiente.
create function privado.partidos_llave(p_datos jsonb)
returns table (
  orden bigint, clave integer, llave text, grupo smallint, ronda smallint,
  posicion smallint, a smallint, b smallint, ganador integer, lado_ganador text,
  perdedor integer, lado_perdedor text
)
language sql immutable set search_path = '' as $$
  select e.orden, x.clave, coalesce(x.llave, 'principal'), x.grupo, x.ronda, x.posicion,
    x.a, x.b, x.ganador, x.lado_ganador, x.perdedor, x.lado_perdedor
  from jsonb_array_elements(coalesce(p_datos -> 'partidos', '[]'))
    with ordinality as e (partido, orden)
  cross join lateral jsonb_to_record(e.partido) as x (
    clave integer, llave text, grupo smallint, ronda smallint, posicion smallint,
    a smallint, b smallint, ganador integer, lado_ganador text, perdedor integer,
    lado_perdedor text);
$$;

-- Valida la forma de la etapa que armó el servidor (D19), la guarda y
-- resuelve los byes, que dependen solo de la siembra (D20).
create function privado.guardar_etapa(
  p_torneo public.torneos, p_numero smallint, p_tipo text, p_datos jsonb,
  p_admin_id uuid
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_etapa public.etapas;
  v_partido public.partidos;
  v_id bigint;
  v_inscritos integer;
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

  -- Los enlaces: siempre hacia un partido posterior de la lista.
  if exists (
    select 1 from privado.partidos_llave(p_datos) x
    group by x.clave having count(*) > 1 or x.clave is null
  ) then
    raise exception 'Cada partido necesita una clave distinta';
  end if;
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
  -- En eliminación, cada semilla aparece en un solo partido.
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

  insert into public.etapas (torneo_id, numero, tipo, mejor_de, mejor_de_final, creado_por)
  values (p_torneo.id, p_numero, p_tipo, (p_datos ->> 'mejor_de')::smallint,
    (p_datos ->> 'mejor_de_final')::smallint, p_admin_id)
  returning * into v_etapa;

  insert into public.participantes_etapa (etapa_id, torneo_id, inscripcion_id, semilla)
  select v_etapa.id, p_torneo.id, x.inscripcion_id, x.semilla
  from jsonb_to_recordset(p_datos -> 'participantes')
    as x (inscripcion_id bigint, semilla smallint);

  -- La final usa su propio mejor de.
  insert into public.partidos (etapa_id, torneo_id, llave, grupo, ronda, posicion,
    mejor_de, participante_a_id, participante_b_id)
  select v_etapa.id, p_torneo.id, x.llave, x.grupo, x.ronda, x.posicion,
    case when x.ganador is null or x.llave = 'gran_final'
      then v_etapa.mejor_de_final else v_etapa.mejor_de end,
    pa.id, pb.id
  from privado.partidos_llave(p_datos) x
  left join public.participantes_etapa pa on pa.etapa_id = v_etapa.id and pa.semilla = x.a
  left join public.participantes_etapa pb on pb.etapa_id = v_etapa.id and pb.semilla = x.b
  order by x.orden;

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

  for v_id in
    with listos as (
      update public.partidos p set estado = 'listo', listo_en = now()
      where p.etapa_id = v_etapa.id and p.estado = 'pendiente'
        and p.participante_a_id is not null and p.participante_b_id is not null
      returning p.id
    )
    select l.id from listos l order by l.id
  loop
    perform privado.avisar_partido(v_id, 'partido_listo');
  end loop;

  return v_etapa.id;
end;
$$;

-- Bloquea el torneo y después el partido, que nunca cambia de torneo.
create function privado.bloquear_partido(p_partido_id bigint) returns public.partidos
language plpgsql set search_path = '' as $$
declare
  v_torneo_id bigint;
  v_partido public.partidos;
begin
  select p.torneo_id into v_torneo_id from public.partidos p where p.id = p_partido_id;
  if not found then
    raise exception 'El partido no existe';
  end if;
  if (privado.bloquear_torneo(v_torneo_id)).estado <> 'en_curso' then
    raise exception 'El torneo no está en curso';
  end if;
  select p.* into v_partido from public.partidos p where p.id = p_partido_id for update;
  return v_partido;
end;
$$;

-- Cada minuto. SKIP LOCKED: si alguien lo está reportando, se revisa después.
create function privado.revisar_partidos_vencidos() returns void
language plpgsql set search_path = '' as $$
declare
  v_id bigint;
begin
  for v_id in
    with vencidos as (
      update public.partidos p set estado = 'en_revision', motivo_revision = 'sin_reporte'
      where p.id in (
        select b.id from public.partidos b
        join public.torneos t on t.id = b.torneo_id
        where b.estado = 'listo' and t.estado = 'en_curso'
          and public.reportar_antes_de(b) <= now()
        for update of b skip locked
      )
      returning p.id
    )
    select v.id from vencidos v order by v.id
  loop
    perform privado.avisar_partido(v_id, 'partido_en_revision');
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Funciones de la API
-- ---------------------------------------------------------------------------

-- p_datos lo arma el servidor con la siembra y la llave (D19).
create function privado.iniciar_torneo(p_torneo_id bigint, p_datos jsonb) returns void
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
  if v_antes.formato <> 'eliminacion_directa' then
    raise exception 'Este formato todavía no se puede iniciar';
  end if;

  update public.torneos t set estado = 'en_curso'
  where t.id = p_torneo_id
  returning t.* into v_despues;
  perform privado.guardar_etapa(v_despues, 1::smallint, v_antes.formato, p_datos, v_admin_id);
  perform privado.auditar_torneo(
    v_admin_id, 'iniciar_torneo', p_torneo_id, v_antes, v_despues, null);
end;
$$;

-- Dos reportes iguales confirman; distintos, lo revisa un admin (D21).
create function privado.reportar_resultado(
  p_partido_id bigint, p_ganador_id bigint, p_juegos_a smallint, p_juegos_b smallint,
  p_por_ausencia boolean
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

  insert into public.reportes_partido (partido_id, participante_id, reportado_por,
    ganador_id, juegos_a, juegos_b, por_ausencia)
  values (p_partido_id, v_lado, v_perfil_id, p_ganador_id, p_juegos_a, p_juegos_b,
    v_ausencia);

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

-- Un admin decide un partido listo o en revisión, con motivo y auditado.
create function privado.resolver_partido(
  p_partido_id bigint, p_ganador_id bigint, p_motivo text, p_por_ausencia boolean,
  p_juegos_a smallint, p_juegos_b smallint
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.partidos;
  v_despues public.partidos;
  v_ausencia boolean := coalesce(p_por_ausencia, false);
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  v_antes := privado.bloquear_partido(p_partido_id);
  if v_antes.estado not in ('listo', 'en_revision') then
    raise exception 'El partido no espera resultado';
  end if;
  perform privado.validar_marcador(v_antes, p_ganador_id, p_juegos_a, p_juegos_b, v_ausencia);

  perform privado.confirmar_partido(
    p_partido_id, p_ganador_id, p_juegos_a, p_juegos_b, v_ausencia, v_admin_id);
  perform privado.avisar_partido(p_partido_id, 'partido_resuelto');

  select p.* into v_despues from public.partidos p where p.id = p_partido_id;
  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, despues, motivo)
  values (v_admin_id, 'resolver_partido', 'partidos', p_partido_id::text,
    to_jsonb(v_antes), to_jsonb(v_despues), btrim(p_motivo));
end;
$$;

-- Guarda los lugares y cierra el torneo (D22, D23). En eliminación directa, el
-- lugar sale de la ronda en que se perdió: la final da el 2.º, las
-- semifinales el 3.º, los cuartos el 5.º.
create function privado.finalizar_torneo(p_torneo_id bigint) returns void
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
  if v_etapa.tipo <> 'eliminacion_directa' then
    raise exception 'Este formato todavía no se puede finalizar';
  end if;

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
-- Lo que cambia en funciones anteriores: la configuración de grupos.
-- create or replace conserva permisos.
-- ---------------------------------------------------------------------------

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
    bolsa_variable_pb, equipos_por_grupo, clasifican_por_grupo, creado_por
  ) values (
    btrim(v_datos.nombre), p_slug, v_datos.descripcion, v_datos.formato,
    v_datos.rango_min_id, v_datos.rango_max_id, v_datos.tipo_horario,
    v_datos.inscripcion_abre_en, v_datos.inscripcion_cierra_en, v_datos.inicio_en,
    v_datos.cupo_equipos, v_datos.minimo_equipos, v_datos.cuota_centavos,
    v_datos.tipo_bolsa, v_datos.bolsa_fija_centavos, v_datos.bolsa_variable_pb,
    v_datos.equipos_por_grupo, v_datos.clasifican_por_grupo, v_admin_id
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
    clasifican_por_grupo = v_datos.clasifican_por_grupo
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
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

create function public.iniciar_torneo(p_torneo_id bigint, p_datos jsonb) returns void
language sql security invoker set search_path = ''
as $$ select privado.iniciar_torneo(p_torneo_id, p_datos); $$;

create function public.reportar_resultado(
  p_partido_id bigint, p_ganador_id bigint, p_juegos_a smallint default null,
  p_juegos_b smallint default null, p_por_ausencia boolean default false
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.reportar_resultado(
    p_partido_id, p_ganador_id, p_juegos_a, p_juegos_b, p_por_ausencia);
$$;

create function public.resolver_partido(
  p_partido_id bigint, p_ganador_id bigint, p_motivo text,
  p_por_ausencia boolean default false, p_juegos_a smallint default null,
  p_juegos_b smallint default null
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.resolver_partido(
    p_partido_id, p_ganador_id, p_motivo, p_por_ausencia, p_juegos_a, p_juegos_b);
$$;

create function public.finalizar_torneo(p_torneo_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.finalizar_torneo(p_torneo_id); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13)
-- ---------------------------------------------------------------------------

revoke all on public.etapas, public.participantes_etapa, public.partidos,
  public.reportes_partido
from public, anon, authenticated, service_role;
grant select on public.etapas, public.participantes_etapa, public.partidos
  to anon, authenticated, service_role;
grant select on public.reportes_partido to authenticated, service_role;

revoke execute on function
  public.reportar_antes_de(public.partidos),
  privado.mis_partidos(),
  privado.avisar_partido(bigint, text, uuid),
  privado.lado_del_capitan(public.partidos),
  privado.validar_marcador(public.partidos, bigint, smallint, smallint, boolean),
  privado.llenar_lado(bigint, text, bigint),
  privado.confirmar_partido(bigint, bigint, smallint, smallint, boolean, uuid),
  privado.partidos_llave(jsonb),
  privado.guardar_etapa(public.torneos, smallint, text, jsonb, uuid),
  privado.bloquear_partido(bigint),
  privado.revisar_partidos_vencidos(),
  privado.iniciar_torneo(bigint, jsonb),
  privado.reportar_resultado(bigint, bigint, smallint, smallint, boolean),
  privado.resolver_partido(bigint, bigint, text, boolean, smallint, smallint),
  privado.finalizar_torneo(bigint),
  public.iniciar_torneo(bigint, jsonb),
  public.reportar_resultado(bigint, bigint, smallint, smallint, boolean),
  public.resolver_partido(bigint, bigint, text, boolean, smallint, smallint),
  public.finalizar_torneo(bigint)
from public, anon, authenticated, service_role;

-- Anónimo no ejecuta funciones: el plazo solo lo ven quienes tienen sesión.
grant execute on function public.reportar_antes_de(public.partidos)
  to authenticated, service_role;

grant execute on function
  privado.mis_partidos(),
  privado.iniciar_torneo(bigint, jsonb),
  privado.reportar_resultado(bigint, bigint, smallint, smallint, boolean),
  privado.resolver_partido(bigint, bigint, text, boolean, smallint, smallint),
  privado.finalizar_torneo(bigint),
  public.iniciar_torneo(bigint, jsonb),
  public.reportar_resultado(bigint, bigint, smallint, smallint, boolean),
  public.resolver_partido(bigint, bigint, text, boolean, smallint, smallint),
  public.finalizar_torneo(bigint)
to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: la llave se ve si el torneo se ve; los reportes, sus capitanes y el admin
-- ---------------------------------------------------------------------------

alter table public.etapas enable row level security;
alter table public.participantes_etapa enable row level security;
alter table public.partidos enable row level security;
alter table public.reportes_partido enable row level security;

-- Las subconsultas aplican la RLS de torneos.
create policy etapas_leer on public.etapas
  for select to anon, authenticated
  using (exists (select 1 from public.torneos t where t.id = torneo_id));
create policy participantes_etapa_leer on public.participantes_etapa
  for select to anon, authenticated
  using (exists (select 1 from public.torneos t where t.id = torneo_id));
create policy partidos_leer on public.partidos
  for select to anon, authenticated
  using (exists (select 1 from public.torneos t where t.id = torneo_id));

create policy reportes_partido_leer on public.reportes_partido
  for select to authenticated
  using (
    partido_id in (select privado.mis_partidos())
    or (select privado.es_admin())
  );

-- ---------------------------------------------------------------------------
-- Tarea (UTC)
-- ---------------------------------------------------------------------------

select cron.schedule('revisar_partidos', '* * * * *',
  'select privado.revisar_partidos_vencidos()');
