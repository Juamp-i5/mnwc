-- Scrims en varios servidores (decidido con Carlos, 30 nov 2026).
--
-- - El anfitrión busca scrim en uno o más de sus servidores
--   (scrims_servidores). Sin elegir, en todos los suyos.
-- - Cualquier equipo la acepta, juegue o no en ese servidor: los equipos se
--   ponen de acuerdo con las cuentas. Si se busca en varios, quien acepta
--   elige en cuál se juega; con uno solo, es ese.
-- - scrims.servidor es donde se juega: nulo mientras esté disponible en
--   varios. Al rechazarla vuelve a buscarse en todos.

create table public.scrims_servidores (
  scrim_id bigint not null references public.scrims (id),
  servidor text not null references public.servidores (codigo),
  constraint scrims_servidores_pk primary key (scrim_id, servidor)
);
create index scrims_servidores_servidor_ix on public.scrims_servidores (servidor);

insert into public.scrims_servidores (scrim_id, servidor)
select s.id, s.servidor from public.scrims s;

alter table public.scrims
  alter column servidor drop not null,
  alter column servidor drop default,
  -- Tomada, confirmada o jugada, ya se sabe dónde.
  add constraint scrims_servidor_acordado_ck
    check (estado not in ('tomada', 'confirmada', 'jugada') or servidor is not null);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

drop function public.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text);
drop function privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text);

create function privado.publicar_scrim(
  p_equipo_id bigint, p_inicio_en timestamptz, p_formato text,
  p_rango_min_id smallint default null, p_rango_max_id smallint default null,
  p_servidores text[] default null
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
    equipo_anfitrion_id, inicio_en, formato, servidor, rango_min_id, rango_max_id, creado_por
  ) values (
    p_equipo_id, p_inicio_en, p_formato,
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
  p_servidores text[] default null
) returns bigint
language sql security invoker set search_path = ''
as $$
  select privado.publicar_scrim(
    p_equipo_id, p_inicio_en, p_formato, p_rango_min_id, p_rango_max_id, p_servidores);
$$;

drop function public.aceptar_scrim(bigint, bigint);
drop function privado.aceptar_scrim(bigint, bigint);

-- Un solo UPDATE que exige "disponible": si dos equipos llegan a la vez, el
-- segundo espera, ya no la encuentra disponible y recibe el error.
create function privado.aceptar_scrim(
  p_scrim_id bigint, p_equipo_id bigint, p_servidor text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ofrecidos text[];
  v_servidor text;
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);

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
  set estado = 'tomada', equipo_rival_id = p_equipo_id, servidor = v_servidor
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
  p_scrim_id bigint, p_equipo_id bigint, p_servidor text default null
) returns void
language sql security invoker set search_path = ''
as $$ select privado.aceptar_scrim(p_scrim_id, p_equipo_id, p_servidor); $$;

-- La de scrims: al rechazar, si se buscaba en varios, vuelve a todos.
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
    end
  where s.id = p_scrim_id and s.estado = 'tomada' and s.inicio_en > now();
  if not found then
    raise exception 'La scrim ya no espera respuesta';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.scrims_servidores enable row level security;
-- Se ve lo que se ve de la scrim.
create policy scrims_servidores_leer on public.scrims_servidores
  for select to anon, authenticated
  using (exists (select 1 from public.scrims s where s.id = scrim_id));
revoke all on public.scrims_servidores from public, anon, authenticated, service_role;
grant select on public.scrims_servidores to anon, authenticated, service_role;

revoke execute on function
  privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[]),
  public.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[]),
  privado.aceptar_scrim(bigint, bigint, text),
  public.aceptar_scrim(bigint, bigint, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[]),
  public.publicar_scrim(bigint, timestamptz, text, smallint, smallint, text[]),
  privado.aceptar_scrim(bigint, bigint, text),
  public.aceptar_scrim(bigint, bigint, text)
to authenticated;
