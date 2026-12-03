-- Contratos al fichar (decidido con Carlos, 1 dic 2026).
--
-- - Al invitar, el equipo puede proponer un contrato hasta una fecha o por un
--   número de torneos. Al aceptar la invitación, el contrato empieza.
-- - Son públicos y solo informativos: el jugador puede salir cuando quiera.
--   Si el contrato termina antes de cumplirse, queda registrado con el motivo.
-- - Supuestos: solo al invitar (por nombre o desde Fichajes), no por enlace.
--   Los torneos que cuentan son los finalizados que jugó con ese equipo desde
--   que empezó el contrato. Motivos: salió él, lo retiraron o se disolvió.

-- ---------------------------------------------------------------------------
-- Lo que propone la invitación
-- ---------------------------------------------------------------------------

alter table public.invitaciones_equipos
  add column contrato_hasta date,
  add column contrato_torneos smallint,
  add constraint invitaciones_equipos_contrato_ck
    check (contrato_hasta is null or contrato_torneos is null),
  add constraint invitaciones_equipos_contrato_torneos_ck
    check (contrato_torneos between 1 and 20);

-- ---------------------------------------------------------------------------
-- Contratos
-- ---------------------------------------------------------------------------

-- Historial: no se borran. La fila se cierra cuando el jugador deja el equipo.
create table public.contratos_equipos (
  id bigint generated always as identity primary key,
  equipo_id bigint not null references public.equipos (id),
  perfil_id uuid not null references public.perfiles (id),
  invitacion_id bigint not null references public.invitaciones_equipos (id),
  inicia_en timestamptz not null default now(),
  -- Uno de los dos: hasta qué día (incluido) o cuántos torneos.
  termina_el date,
  torneos smallint,
  salida_en timestamptz,
  motivo_salida text,
  antes_de_tiempo boolean,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  constraint contratos_equipos_invitacion_uk unique (invitacion_id),
  constraint contratos_equipos_plazo_ck check ((termina_el is null) <> (torneos is null)),
  constraint contratos_equipos_torneos_ck check (torneos between 1 and 20),
  constraint contratos_equipos_motivo_ck
    check (motivo_salida in ('salio', 'retirado', 'disuelto')),
  constraint contratos_equipos_salida_ck check (
    (salida_en is null) = (motivo_salida is null)
    and (salida_en is null) = (antes_de_tiempo is null)
    and salida_en >= inicia_en
  )
);
create unique index contratos_equipos_vigente_uk
  on public.contratos_equipos (equipo_id, perfil_id) where salida_en is null;
create index contratos_equipos_equipo_id_ix on public.contratos_equipos (equipo_id);
create index contratos_equipos_perfil_id_ix on public.contratos_equipos (perfil_id);
create index contratos_equipos_creado_por_ix on public.contratos_equipos (creado_por);

-- Cada contrato con los torneos finalizados que el jugador jugó con el equipo
-- desde que firmó. Se calcula: no se guarda. Con security_invoker, quien la lee
-- solo cuenta las inscripciones que puede ver; las confirmadas son públicas.
create view public.contratos_con_torneos with (security_invoker = true) as
select c.*,
  (
    select count(distinct i.torneo_id)::integer
    from public.inscripciones_jugadores ij
    join public.inscripciones i on i.id = ij.inscripcion_id
    join public.torneos t on t.id = i.torneo_id
    where ij.jugador_id = c.perfil_id
      and ij.retirado_en is null
      and i.equipo_id = c.equipo_id
      and i.estado = 'confirmada'
      and t.estado = 'finalizado'
      and t.inicio_en >= c.inicia_en
  ) as torneos_jugados
from public.contratos_equipos c;

-- Al salir del equipo, cierra su contrato. Diferido: un cambio de rol cierra
-- una fila y abre otra en la misma transacción, y eso no es salir.
create function privado.cerrar_contrato() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_contrato public.contratos_equipos;
  v_disuelto boolean;
begin
  perform 1 from public.jugadores_equipos j
  where j.equipo_id = new.equipo_id and j.perfil_id = new.perfil_id and j.salida_en is null;
  if found then
    return null;
  end if;

  select c.* into v_contrato from public.contratos_equipos c
  where c.equipo_id = new.equipo_id and c.perfil_id = new.perfil_id and c.salida_en is null
  for update;
  if not found then
    return null;
  end if;

  select e.disuelto_en is not null into v_disuelto
  from public.equipos e where e.id = new.equipo_id;

  update public.contratos_equipos c
  set salida_en = new.salida_en,
      motivo_salida = case
        when v_disuelto then 'disuelto'
        when new.salida_por = new.perfil_id then 'salio'
        else 'retirado'
      end,
      -- El día se cuenta en la hora del sitio, como las demás fechas.
      antes_de_tiempo = case
        when c.termina_el is not null
          then (new.salida_en at time zone 'America/Mexico_City')::date < c.termina_el
        else (select v.torneos_jugados from public.contratos_con_torneos v where v.id = c.id)
          < c.torneos
      end
  where c.id = v_contrato.id;
  return null;
end;
$$;

create constraint trigger jugadores_equipos_cerrar_contrato
  after update of salida_en on public.jugadores_equipos
  deferrable initially deferred
  for each row when (old.salida_en is null and new.salida_en is not null)
  execute function privado.cerrar_contrato();

-- ---------------------------------------------------------------------------
-- Invitar y aceptar
-- ---------------------------------------------------------------------------

-- La de fichajes, más el contrato. Con defaults: el código publicado antes de
-- esta migración la sigue llamando sin él.
drop function public.invitar_jugador(bigint, uuid, text, text, text);
drop function privado.invitar_jugador(bigint, uuid, text, text, text);

create function privado.invitar_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text default null,
  p_nota text default null, p_contrato_hasta date default null,
  p_contrato_torneos smallint default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
  v_invitacion_id bigint;
begin
  perform 1 from public.perfiles p
  where p.id = p_perfil_id and p.anonimizado_en is null;
  if not found then
    raise exception 'El jugador no existe';
  end if;

  perform 1 from public.jugadores_equipos j
  where j.equipo_id = p_equipo_id and j.perfil_id = p_perfil_id and j.salida_en is null;
  if found then
    raise exception 'El jugador ya está en el equipo';
  end if;

  if p_contrato_hasta <= current_date and p_contrato_torneos is null then
    raise exception 'El contrato debe terminar después de hoy';
  end if;

  insert into public.invitaciones_equipos
    (equipo_id, perfil_id, tipo, rol_juego, nota, contrato_hasta, contrato_torneos, creado_por)
  values (p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, nullif(btrim(p_nota), ''),
    p_contrato_hasta, p_contrato_torneos, v_capitan_id)
  returning id into v_invitacion_id;
  return v_invitacion_id;
end;
$$;

-- La de fase 1, más el contrato que proponía la invitación.
create or replace function privado.responder_invitacion(p_invitacion_id bigint, p_aceptar boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_invitacion public.invitaciones_equipos;
begin
  if p_aceptar is null then
    raise exception 'Indica si aceptas la invitación';
  end if;

  select i.* into v_invitacion from public.invitaciones_equipos i
  where i.id = p_invitacion_id and i.perfil_id = v_perfil_id;
  if not found then
    raise exception 'La invitación no existe';
  end if;

  -- Siempre equipo antes que invitación; el UPDATE relee el estado ya bloqueado.
  perform privado.bloquear_equipo(v_invitacion.equipo_id);
  update public.invitaciones_equipos i
  set estado = case when p_aceptar then 'aceptada' else 'rechazada' end,
      respondida_en = now()
  where i.id = p_invitacion_id and i.estado = 'pendiente';
  if not found then
    raise exception 'La invitación ya no está pendiente';
  end if;

  if p_aceptar then
    if v_invitacion.contrato_hasta <= current_date then
      raise exception 'El contrato de esta invitación ya venció; pide otra invitación';
    end if;
    perform privado.abrir_membresia(
      v_invitacion.equipo_id, v_perfil_id, v_invitacion.tipo,
      v_invitacion.rol_juego, false, v_perfil_id);
    if v_invitacion.contrato_hasta is not null or v_invitacion.contrato_torneos is not null then
      insert into public.contratos_equipos
        (equipo_id, perfil_id, invitacion_id, termina_el, torneos, creado_por)
      values (v_invitacion.equipo_id, v_perfil_id, v_invitacion.id,
        v_invitacion.contrato_hasta, v_invitacion.contrato_torneos, v_invitacion.creado_por);
    end if;
  end if;
end;
$$;

create function public.invitar_jugador(
  p_equipo_id bigint, p_perfil_id uuid, p_tipo text, p_rol_juego text default null,
  p_nota text default null, p_contrato_hasta date default null,
  p_contrato_torneos smallint default null
) returns bigint
language sql security invoker set search_path = ''
as $$
  select privado.invitar_jugador(
    p_equipo_id, p_perfil_id, p_tipo, p_rol_juego, p_nota, p_contrato_hasta, p_contrato_torneos);
$$;

-- ---------------------------------------------------------------------------
-- Permisos (D13). create or replace conserva los permisos anteriores.
-- ---------------------------------------------------------------------------

revoke all on public.contratos_equipos, public.contratos_con_torneos
  from public, anon, authenticated, service_role;
grant select on public.contratos_equipos, public.contratos_con_torneos
  to anon, authenticated, service_role;

revoke execute on function
  privado.cerrar_contrato(),
  privado.invitar_jugador(bigint, uuid, text, text, text, date, smallint),
  public.invitar_jugador(bigint, uuid, text, text, text, date, smallint)
from public, anon, authenticated, service_role;

grant execute on function
  privado.invitar_jugador(bigint, uuid, text, text, text, date, smallint),
  public.invitar_jugador(bigint, uuid, text, text, text, date, smallint)
to authenticated;

alter table public.contratos_equipos enable row level security;

-- Públicos, como el roster.
create policy contratos_equipos_leer on public.contratos_equipos
  for select to anon, authenticated using (true);
