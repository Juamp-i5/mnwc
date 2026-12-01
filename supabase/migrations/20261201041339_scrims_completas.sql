-- Scrims completas (roadmap de Carlos, 30 nov 2026). Cambia la regla de
-- scrims ("publica, acepta, confirma") con dos cosas que pidió:
--
-- - Formatos: mejor de 1, 3, 5 o 7, o de 2 a 7 partidas (P2..P7).
-- - Franja: fin_en opcional ("de 5 a 6 pm"), de hasta 12 horas.
-- - Contrapropuesta: quien acepta puede proponer otro inicio, fin o formato.
--   El anfitrión la confirma (y se aplica) o la rechaza (vuelve a estar
--   disponible tal como estaba).
-- - Calificaciones: después de jugarla, cada equipo califica al otro de 0 a
--   10, una vez, con comentario opcional. Las escribe el propietario o un
--   manager. Son públicas, igual que el promedio de cada equipo.

alter table public.scrims
  drop constraint scrims_formato_ck,
  add constraint scrims_formato_ck check (formato in (
    'BO1', 'BO3', 'BO5', 'BO7', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'
  )),
  add column fin_en timestamptz,
  add column propuesta_inicio_en timestamptz,
  add column propuesta_fin_en timestamptz,
  add column propuesta_formato text,
  add constraint scrims_fin_ck
    check (fin_en > inicio_en and fin_en <= inicio_en + interval '12 hours'),
  add constraint scrims_propuesta_formato_ck check (propuesta_formato in (
    'BO1', 'BO3', 'BO5', 'BO7', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'
  )),
  -- Solo una tomada espera respuesta a una propuesta.
  add constraint scrims_propuesta_ck check (
    estado = 'tomada' or (
      propuesta_inicio_en is null and propuesta_fin_en is null
      and propuesta_formato is null
    )
  ),
  add constraint scrims_propuesta_fin_ck check (
    propuesta_fin_en > coalesce(propuesta_inicio_en, inicio_en)
    and propuesta_fin_en <= coalesce(propuesta_inicio_en, inicio_en) + interval '12 hours'
  );

create table public.resenas_scrims (
  id bigint generated always as identity primary key,
  scrim_id bigint not null references public.scrims (id),
  equipo_id bigint not null references public.equipos (id),
  equipo_calificado_id bigint not null references public.equipos (id),
  puntaje smallint not null,
  comentario text,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  constraint resenas_scrims_puntaje_ck check (puntaje between 0 and 10),
  constraint resenas_scrims_comentario_ck
    check (char_length(comentario) between 1 and 500 and comentario = btrim(comentario)),
  constraint resenas_scrims_equipos_ck check (equipo_id <> equipo_calificado_id),
  constraint resenas_scrims_scrim_equipo_uk unique (scrim_id, equipo_id)
);
create index resenas_scrims_equipo_id_ix on public.resenas_scrims (equipo_id);
create index resenas_scrims_calificado_ix on public.resenas_scrims (equipo_calificado_id);
create index resenas_scrims_creado_por_ix on public.resenas_scrims (creado_por);

-- El promedio se calcula: no se guarda.
create view public.calificaciones_equipos with (security_invoker = true) as
  select r.equipo_calificado_id as equipo_id,
    round(avg(r.puntaje), 1) as promedio,
    count(*) as resenas
  from public.resenas_scrims r
  group by r.equipo_calificado_id;

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

drop function public.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[]);
drop function privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[]);

-- La de scrims_varios_servidores, más el fin de la franja.
create function privado.publicar_scrim(
  p_equipo_id bigint, p_inicio_en timestamptz, p_formato text,
  p_rango_min_id smallint default null, p_rango_max_id smallint default null,
  p_servidores text[] default null, p_fin_en timestamptz default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_del_equipo text[];
  v_ofrecidos text[];
  v_scrim_id bigint;
begin
  if p_inicio_en is null or p_inicio_en <= now() then
    raise exception 'La scrim debe empezar en el futuro';
  end if;

  select array_agg(s.servidor) into v_del_equipo
  from public.equipos_servidores s where s.equipo_id = p_equipo_id;
  if p_servidores is null or cardinality(p_servidores) = 0 then
    v_ofrecidos := v_del_equipo;
  elsif p_servidores <@ v_del_equipo then
    select array_agg(distinct x) into v_ofrecidos from unnest(p_servidores) x;
  else
    raise exception 'Tu equipo no juega en ese servidor';
  end if;

  insert into public.scrims (
    equipo_anfitrion_id, inicio_en, fin_en, formato, servidor, rango_min_id, rango_max_id,
    creado_por
  ) values (
    p_equipo_id, p_inicio_en, p_fin_en, p_formato,
    case when cardinality(v_ofrecidos) = 1 then v_ofrecidos[1] end,
    p_rango_min_id, p_rango_max_id, v_perfil_id
  )
  returning id into v_scrim_id;

  insert into public.scrims_servidores (scrim_id, servidor)
  select v_scrim_id, x from unnest(v_ofrecidos) x;
  return v_scrim_id;
end;
$$;

create function public.publicar_scrim(
  p_equipo_id bigint, p_inicio_en timestamptz, p_formato text,
  p_rango_min_id smallint default null, p_rango_max_id smallint default null,
  p_servidores text[] default null, p_fin_en timestamptz default null
) returns bigint
language sql security invoker set search_path = ''
as $$
  select privado.publicar_scrim(
    p_equipo_id, p_inicio_en, p_formato, p_rango_min_id, p_rango_max_id, p_servidores, p_fin_en);
$$;

drop function public.aceptar_scrim(bigint, bigint, text);
drop function privado.aceptar_scrim(bigint, bigint, text);

-- La de scrims_varios_servidores, más la contrapropuesta: inicio, fin o
-- formato distintos quedan aparte hasta que el anfitrión responda.
create function privado.aceptar_scrim(
  p_scrim_id bigint, p_equipo_id bigint, p_servidor text default null,
  p_inicio_en timestamptz default null, p_fin_en timestamptz default null,
  p_formato text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ofrecidos text[];
  v_servidor text;
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);
  if p_inicio_en is not null and p_inicio_en <= now() then
    raise exception 'La scrim debe empezar en el futuro';
  end if;

  select array_agg(o.servidor) into v_ofrecidos
  from public.scrims_servidores o where o.scrim_id = p_scrim_id;
  if p_servidor is null then
    if coalesce(cardinality(v_ofrecidos), 0) <> 1 then
      raise exception 'Elige uno de los servidores de la scrim';
    end if;
    v_servidor := v_ofrecidos[1];
  elsif p_servidor = any (v_ofrecidos) then
    v_servidor := p_servidor;
  else
    raise exception 'La scrim no se busca en ese servidor';
  end if;

  update public.scrims s
  set estado = 'tomada', equipo_rival_id = p_equipo_id, servidor = v_servidor,
      propuesta_inicio_en = p_inicio_en,
      propuesta_fin_en = p_fin_en,
      propuesta_formato = p_formato
  where s.id = p_scrim_id and s.estado = 'disponible' and s.inicio_en > now()
    and s.equipo_anfitrion_id <> p_equipo_id;
  if not found then
    perform 1 from public.scrims s
    where s.id = p_scrim_id and s.equipo_anfitrion_id = p_equipo_id;
    if found then
      raise exception 'No puedes aceptar una scrim de tu propio equipo';
    end if;
    raise exception 'La scrim ya no está disponible';
  end if;
end;
$$;

create function public.aceptar_scrim(
  p_scrim_id bigint, p_equipo_id bigint, p_servidor text default null,
  p_inicio_en timestamptz default null, p_fin_en timestamptz default null,
  p_formato text default null
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.aceptar_scrim(
    p_scrim_id, p_equipo_id, p_servidor, p_inicio_en, p_fin_en, p_formato);
$$;

-- La de scrims_varios_servidores: al confirmar se aplica la propuesta; al
-- rechazar se descarta.
create or replace function privado.responder_scrim(p_scrim_id bigint, p_aceptar boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_anfitrion_id bigint;
begin
  if p_aceptar is null then
    raise exception 'Falta la respuesta';
  end if;
  select s.equipo_anfitrion_id into v_anfitrion_id
  from public.scrims s where s.id = p_scrim_id;
  if not found then
    raise exception 'La scrim no existe';
  end if;
  -- El anfitrión nunca cambia.
  perform privado.bloquear_equipo_como_capitan(v_anfitrion_id);

  update public.scrims s set
    estado = case when p_aceptar then 'confirmada' else 'disponible' end,
    equipo_rival_id = case when p_aceptar then s.equipo_rival_id end,
    servidor = case
      when p_aceptar then s.servidor
      when (select count(*) from public.scrims_servidores o where o.scrim_id = s.id) = 1
        then s.servidor
    end,
    inicio_en = case when p_aceptar then coalesce(s.propuesta_inicio_en, s.inicio_en)
      else s.inicio_en end,
    -- Con otro inicio, la franja es la que se propuso (o ninguna).
    fin_en = case
      when not p_aceptar then s.fin_en
      when s.propuesta_inicio_en is not null then s.propuesta_fin_en
      else coalesce(s.propuesta_fin_en, s.fin_en)
    end,
    formato = case when p_aceptar then coalesce(s.propuesta_formato, s.formato)
      else s.formato end,
    propuesta_inicio_en = null,
    propuesta_fin_en = null,
    propuesta_formato = null
  where s.id = p_scrim_id and s.estado = 'tomada' and s.inicio_en > now();
  if not found then
    raise exception 'La scrim ya no espera respuesta';
  end if;
end;
$$;

-- Cancelar o cerrar una tomada descarta su propuesta: si no, el CHECK de la
-- propuesta lo impediría.
create function privado.descartar_propuesta_scrim() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.estado <> 'tomada' then
    new.propuesta_inicio_en := null;
    new.propuesta_fin_en := null;
    new.propuesta_formato := null;
  end if;
  return new;
end;
$$;

create trigger scrims_descartar_propuesta before update of estado on public.scrims
  for each row execute function privado.descartar_propuesta_scrim();

-- Cada equipo califica al otro una vez, después de jugarla.
create function privado.calificar_scrim(
  p_scrim_id bigint, p_equipo_id bigint, p_puntaje smallint, p_comentario text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_scrim public.scrims;
begin
  select s.* into v_scrim from public.scrims s where s.id = p_scrim_id;
  if not found or p_equipo_id not in (v_scrim.equipo_anfitrion_id, v_scrim.equipo_rival_id) then
    raise exception 'Tu equipo no jugó esta scrim';
  end if;
  if v_scrim.estado <> 'jugada' then
    raise exception 'Solo se califica una scrim jugada';
  end if;

  insert into public.resenas_scrims
    (scrim_id, equipo_id, equipo_calificado_id, puntaje, comentario, creado_por)
  values (
    p_scrim_id, p_equipo_id,
    case when p_equipo_id = v_scrim.equipo_anfitrion_id
      then v_scrim.equipo_rival_id else v_scrim.equipo_anfitrion_id end,
    p_puntaje, nullif(btrim(p_comentario), ''), v_perfil_id
  );
end;
$$;

create function public.calificar_scrim(
  p_scrim_id bigint, p_equipo_id bigint, p_puntaje smallint, p_comentario text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.calificar_scrim(p_scrim_id, p_equipo_id, p_puntaje, p_comentario); $$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.resenas_scrims enable row level security;
create policy resenas_scrims_leer on public.resenas_scrims
  for select to anon, authenticated using (true);
revoke all on public.resenas_scrims from public, anon, authenticated, service_role;
grant select on public.resenas_scrims to anon, authenticated, service_role;

revoke all on public.calificaciones_equipos from public, anon, authenticated, service_role;
grant select on public.calificaciones_equipos to anon, authenticated, service_role;

revoke execute on function
  privado.descartar_propuesta_scrim(),
  privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[], timestamptz),
  public.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[], timestamptz),
  privado.aceptar_scrim(bigint, bigint, text, timestamptz, timestamptz, text),
  public.aceptar_scrim(bigint, bigint, text, timestamptz, timestamptz, text),
  privado.calificar_scrim(bigint, bigint, smallint, text),
  public.calificar_scrim(bigint, bigint, smallint, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[], timestamptz),
  public.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[], timestamptz),
  privado.aceptar_scrim(bigint, bigint, text, timestamptz, timestamptz, text),
  public.aceptar_scrim(bigint, bigint, text, timestamptz, timestamptz, text),
  privado.calificar_scrim(bigint, bigint, smallint, text),
  public.calificar_scrim(bigint, bigint, smallint, text)
to authenticated;
