-- Fase 2, segunda parte: inscripciones gratis. Sin pagos.
-- El porqué de cada decisión está en docs/modelo-base-datos.md (D2, D4, D5 y D17).

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

-- Sin creado_por: es capitan_id. Los estados de pago llegan con los pagos.
create table public.inscripciones (
  id bigint generated always as identity primary key,
  torneo_id bigint not null references public.torneos (id),
  equipo_id bigint not null references public.equipos (id),
  capitan_id uuid not null references public.perfiles (id),
  estado text not null default 'confirmada',
  cancelada_en timestamptz,
  creado_en timestamptz not null default now(),
  constraint inscripciones_estado_ck check (estado in ('confirmada', 'cancelada')),
  constraint inscripciones_cancelada_ck
    check ((estado = 'cancelada') = (cancelada_en is not null)),
  -- Para la FK compuesta de inscripciones_jugadores.
  constraint inscripciones_id_torneo_uk unique (id, torneo_id)
);
create unique index inscripciones_activa_uk
  on public.inscripciones (torneo_id, equipo_id) where estado = 'confirmada';
create index inscripciones_torneo_estado_ix on public.inscripciones (torneo_id, estado);
create index inscripciones_equipo_id_ix on public.inscripciones (equipo_id);
create index inscripciones_capitan_id_ix on public.inscripciones (capitan_id);

-- Foto del roster al inscribirse. Sin creado_por: lo tiene la inscripción.
create table public.inscripciones_jugadores (
  id bigint generated always as identity primary key,
  inscripcion_id bigint not null,
  torneo_id bigint not null,
  jugador_id uuid not null references public.perfiles (id),
  cuenta_riot_id bigint not null references public.cuentas_riot (id),
  rango_id smallint references public.rangos (id),
  rango_actualizado_en timestamptz,
  tipo text not null,
  rol_juego text not null,
  retirado_en timestamptz,
  creado_en timestamptz not null default now(),
  constraint inscripciones_jugadores_inscripcion_fk
    foreign key (inscripcion_id, torneo_id) references public.inscripciones (id, torneo_id),
  constraint inscripciones_jugadores_tipo_ck check (tipo in ('titular', 'suplente')),
  constraint inscripciones_jugadores_rol_juego_ck
    check (rol_juego in ('top', 'jungla', 'mid', 'adc', 'support', 'coach', 'fill'))
);
-- Un jugador y una cuenta, un equipo por torneo (D4).
create unique index inscripciones_jugadores_jugador_uk
  on public.inscripciones_jugadores (torneo_id, jugador_id) where retirado_en is null;
create unique index inscripciones_jugadores_cuenta_uk
  on public.inscripciones_jugadores (torneo_id, cuenta_riot_id) where retirado_en is null;
create index inscripciones_jugadores_inscripcion_ix
  on public.inscripciones_jugadores (inscripcion_id, torneo_id);
create index inscripciones_jugadores_jugador_id_ix
  on public.inscripciones_jugadores (jugador_id);
create index inscripciones_jugadores_cuenta_riot_id_ix
  on public.inscripciones_jugadores (cuenta_riot_id);
create index inscripciones_jugadores_rango_id_ix
  on public.inscripciones_jugadores (rango_id);

alter table public.notificaciones
  add column inscripcion_jugador_id bigint references public.inscripciones_jugadores (id),
  add constraint notificaciones_inscripcion_jugador_id_uk unique (inscripcion_jugador_id),
  drop constraint notificaciones_tipo_ck,
  drop constraint notificaciones_datos_ck,
  add constraint notificaciones_tipo_ck check (tipo in (
    'riot_vinculada', 'riot_fallida', 'invitacion_equipo', 'inscripcion_torneo')),
  add constraint notificaciones_datos_ck check (
    (tipo = 'invitacion_equipo') = (invitacion_id is not null)
    and (tipo in ('riot_vinculada', 'riot_fallida')) = (riot_id is not null)
    and (tipo = 'inscripcion_torneo') = (inscripcion_jugador_id is not null)
  );

-- ---------------------------------------------------------------------------
-- Para las políticas: sin parámetros y solo sobre auth.uid(). Evita la
-- recursión entre las políticas de las dos tablas.
-- ---------------------------------------------------------------------------

create function privado.mis_inscripciones() returns setof bigint
language sql stable security definer set search_path = '' as $$
  select j.inscripcion_id
  from public.inscripciones_jugadores j
  where j.jugador_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Auxiliares internas: nadie recibe EXECUTE.
-- Orden de bloqueo: perfil propio -> torneo -> equipo -> cuentas o inscripción.
-- ---------------------------------------------------------------------------

-- Requiere el torneo bloqueado para decidir con el resultado.
create function privado.contar_inscritos(p_torneo_id bigint) returns integer
language sql stable set search_path = '' as $$
  select count(*)::integer from public.inscripciones i
  where i.torneo_id = p_torneo_id and i.estado = 'confirmada';
$$;

create function privado.exigir_inscripcion_abierta(p_torneo public.torneos) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_torneo.estado is distinct from 'publicado'
    or now() < p_torneo.inscripcion_abre_en
    or now() >= p_torneo.inscripcion_cierra_en
  then
    raise exception 'Las inscripciones no están abiertas';
  end if;
end;
$$;

-- El roster actual y lo que le impide a cada quien entrar al torneo; nulo si
-- cumple. Es el único lugar con las reglas de elegibilidad [S22].
create function privado.candidatos_inscripcion(p_torneo_id bigint, p_equipo_id bigint)
returns table (
  jugador_id uuid, nombre_usuario text, tipo text, rol_juego text,
  cuenta_riot_id bigint, rango_id smallint, rango_actualizado_en timestamptz,
  problema text
)
language sql stable set search_path = '' as $$
  select j.perfil_id, p.nombre_usuario, j.tipo, j.rol_juego, c.id, c.rango_id,
    c.rango_actualizado_en,
    case
      when c.id is null then 'sin_cuenta'
      when exists (
        select 1 from public.inscripciones_jugadores ij
        where ij.torneo_id = t.id and ij.retirado_en is null
          and (ij.jugador_id = j.perfil_id or ij.cuenta_riot_id = c.id)
      ) then 'ya_inscrito'
      when c.rango_id is null and coalesce(t.rango_min_id, t.rango_max_id) is not null
        then 'sin_rango'
      when c.rango_id < t.rango_min_id then 'rango_bajo'
      when c.rango_id > t.rango_max_id then 'rango_alto'
    end
  from public.torneos t
  join public.jugadores_equipos j
    on j.equipo_id = p_equipo_id and j.salida_en is null
    and j.tipo in ('titular', 'suplente')
  join public.perfiles p on p.id = j.perfil_id
  left join public.cuentas_riot c on c.perfil_id = j.perfil_id
  where t.id = p_torneo_id;
$$;

-- Con p_inscripcion_id nulo, todas las del torneo.
create function privado.cerrar_inscripciones(p_torneo_id bigint, p_inscripcion_id bigint)
returns void
language sql set search_path = '' as $$
  with canceladas as (
    update public.inscripciones i set estado = 'cancelada', cancelada_en = now()
    where i.torneo_id = p_torneo_id and i.estado = 'confirmada'
      and (p_inscripcion_id is null or i.id = p_inscripcion_id)
    returning i.id
  )
  update public.inscripciones_jugadores j set retirado_en = now()
  where j.inscripcion_id in (select c.id from canceladas c) and j.retirado_en is null;
$$;

-- El torneo se bloquea antes que la inscripción; su torneo_id nunca cambia.
create function privado.bloquear_inscripcion(p_inscripcion_id bigint)
returns public.inscripciones
language plpgsql set search_path = '' as $$
declare
  v_torneo_id bigint;
  v_torneo public.torneos;
  v_inscripcion public.inscripciones;
begin
  select i.torneo_id into v_torneo_id
  from public.inscripciones i where i.id = p_inscripcion_id;
  if not found then
    raise exception 'La inscripción no existe';
  end if;
  v_torneo := privado.bloquear_torneo(v_torneo_id);
  if v_torneo.estado not in ('publicado', 'en_curso') then
    raise exception 'El torneo ya terminó o está cancelado';
  end if;

  select i.* into v_inscripcion
  from public.inscripciones i where i.id = p_inscripcion_id for update;
  if v_inscripcion.estado <> 'confirmada' then
    raise exception 'La inscripción ya está cancelada';
  end if;
  return v_inscripcion;
end;
$$;

-- En un torneo que no ha terminado. Se pregunta por un equipo o por una cuenta.
create function privado.tiene_inscripcion_activa(p_equipo_id bigint, p_cuenta_riot_id bigint)
returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1
    from public.inscripciones i
    join public.torneos t on t.id = i.torneo_id
    where i.equipo_id = p_equipo_id and i.estado = 'confirmada'
      and t.estado in ('publicado', 'en_curso')
  ) or exists (
    select 1
    from public.inscripciones_jugadores j
    join public.torneos t on t.id = j.torneo_id
    where j.cuenta_riot_id = p_cuenta_riot_id and j.retirado_en is null
      and t.estado in ('publicado', 'en_curso')
  );
$$;

-- ---------------------------------------------------------------------------
-- Inscribir: solo el capitán
-- ---------------------------------------------------------------------------

create function privado.revisar_inscripcion(p_torneo_id bigint, p_equipo_id bigint)
returns table (
  jugador_id uuid, nombre_usuario text, tipo text, rol_juego text,
  rango_id smallint, rango_actualizado_en timestamptz, problema text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_torneo public.torneos;
begin
  if p_equipo_id is null
    or p_equipo_id not in (select privado.equipos_que_capitaneo())
  then
    raise exception 'Solo el capitán puede hacer esto' using errcode = '42501';
  end if;
  select t.* into v_torneo from public.torneos t where t.id = p_torneo_id;
  perform privado.exigir_inscripcion_abierta(v_torneo);

  return query
    select c.jugador_id, c.nombre_usuario, c.tipo, c.rol_juego, c.rango_id,
      c.rango_actualizado_en, c.problema
    from privado.candidatos_inscripcion(p_torneo_id, p_equipo_id) c;
end;
$$;

create function privado.inscribir_equipo(p_torneo_id bigint, p_equipo_id bigint)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.exigir_perfil();
  v_torneo public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_inscripcion_id bigint;
begin
  perform privado.bloquear_equipo_como_capitan(p_equipo_id);

  perform privado.exigir_inscripcion_abierta(v_torneo);
  if v_torneo.cuota_centavos > 0 then
    raise exception 'Este torneo se inscribe con un pago';
  end if;
  perform 1 from public.inscripciones i
  where i.torneo_id = p_torneo_id and i.equipo_id = p_equipo_id
    and i.estado = 'confirmada';
  if found then
    raise exception 'El equipo ya está inscrito';
  end if;
  if privado.contar_inscritos(p_torneo_id) >= v_torneo.cupo_equipos then
    raise exception 'Ya no hay lugares';
  end if;

  -- Una desvinculación simultánea espera y después ve la inscripción.
  perform 1
  from public.cuentas_riot c
  join public.jugadores_equipos j on j.perfil_id = c.perfil_id
  where j.equipo_id = p_equipo_id and j.salida_en is null
  order by c.id
  for share of c;
  if (
    select count(*) from privado.candidatos_inscripcion(p_torneo_id, p_equipo_id) c
    where c.tipo = 'titular' and c.problema is null
  ) < 5 then
    raise exception 'El equipo necesita 5 titulares que cumplan los requisitos';
  end if;

  insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
  values (p_torneo_id, p_equipo_id, v_capitan_id)
  returning id into v_inscripcion_id;

  -- Los suplentes que no cumplen quedan fuera.
  insert into public.inscripciones_jugadores (
    inscripcion_id, torneo_id, jugador_id, cuenta_riot_id, rango_id,
    rango_actualizado_en, tipo, rol_juego
  )
  select v_inscripcion_id, p_torneo_id, c.jugador_id, c.cuenta_riot_id, c.rango_id,
    c.rango_actualizado_en, c.tipo, c.rol_juego
  from privado.candidatos_inscripcion(p_torneo_id, p_equipo_id) c
  where c.problema is null;

  insert into public.notificaciones (perfil_id, tipo, inscripcion_jugador_id)
  select j.jugador_id, 'inscripcion_torneo', j.id
  from public.inscripciones_jugadores j
  where j.inscripcion_id = v_inscripcion_id and j.jugador_id <> v_capitan_id;

  return v_inscripcion_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Correcciones: solo admins, auditadas
-- ---------------------------------------------------------------------------

create function privado.liberar_jugador(
  p_inscripcion_id bigint, p_jugador_id uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_jugador public.inscripciones_jugadores;
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  perform privado.bloquear_inscripcion(p_inscripcion_id);

  update public.inscripciones_jugadores j set retirado_en = now()
  where j.inscripcion_id = p_inscripcion_id and j.jugador_id = p_jugador_id
    and j.retirado_en is null
  returning j.* into v_jugador;
  if not found then
    raise exception 'El jugador no está en la inscripción';
  end if;

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, motivo)
  values (v_admin_id, 'liberar_jugador', 'inscripciones', p_inscripcion_id::text,
    jsonb_build_object('jugador_id', p_jugador_id, 'tipo', v_jugador.tipo),
    btrim(p_motivo));
end;
$$;

create function privado.cancelar_inscripcion(p_inscripcion_id bigint, p_motivo text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.inscripciones;
  v_despues public.inscripciones;
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  v_antes := privado.bloquear_inscripcion(p_inscripcion_id);
  perform privado.cerrar_inscripciones(v_antes.torneo_id, p_inscripcion_id);

  select i.* into v_despues from public.inscripciones i where i.id = p_inscripcion_id;
  insert into privado.auditoria
    (actor_id, accion, tabla, registro_id, antes, despues, motivo)
  values (v_admin_id, 'cancelar_inscripcion', 'inscripciones', p_inscripcion_id::text,
    to_jsonb(v_antes), to_jsonb(v_despues), btrim(p_motivo));
end;
$$;

-- ---------------------------------------------------------------------------
-- Lo que cambia en funciones anteriores. create or replace conserva permisos.
-- ---------------------------------------------------------------------------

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
      v_antes.tipo_bolsa, v_antes.bolsa_fija_centavos, v_antes.bolsa_variable_pb
    ) is distinct from (
      v_datos.formato, v_datos.rango_min_id, v_datos.rango_max_id, v_datos.cuota_centavos,
      v_datos.tipo_bolsa, v_datos.bolsa_fija_centavos, v_datos.bolsa_variable_pb
    ) then
      raise exception 'Con equipos inscritos no cambian la cuota, la bolsa, el formato ni los rangos';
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
    bolsa_variable_pb = v_datos.bolsa_variable_pb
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

create or replace function privado.cancelar_torneo(p_torneo_id bigint, p_motivo text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.torneos := privado.bloquear_torneo(p_torneo_id);
  v_despues public.torneos;
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  if v_antes.estado not in ('borrador', 'publicado', 'en_curso') then
    raise exception 'El torneo ya terminó o está cancelado';
  end if;

  update public.torneos t set estado = 'cancelado'
  where t.id = p_torneo_id
  returning t.* into v_despues;
  perform privado.cerrar_inscripciones(p_torneo_id, null);
  perform privado.auditar_torneo(
    v_admin_id, 'cancelar_torneo', p_torneo_id, v_antes, v_despues, btrim(p_motivo));
end;
$$;

create or replace function privado.disolver_equipo(p_equipo_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_capitan_id uuid := privado.bloquear_equipo_como_capitan(p_equipo_id);
begin
  if privado.tiene_inscripcion_activa(p_equipo_id, null) then
    raise exception 'El equipo está inscrito en un torneo que no ha terminado';
  end if;

  update public.invitaciones_equipos i
  set estado = 'cancelada', respondida_en = now()
  where i.equipo_id = p_equipo_id and i.estado = 'pendiente';

  update public.jugadores_equipos j
  set salida_en = clock_timestamp(), salida_por = v_capitan_id
  where j.equipo_id = p_equipo_id and j.salida_en is null;

  update public.equipos e set disuelto_en = now() where e.id = p_equipo_id;
end;
$$;

-- Primero el UPDATE: espera a una inscripción en curso y después la ve.
create or replace function privado.soltar_cuenta_riot(p_perfil_id uuid, p_actor_id uuid)
returns boolean
language plpgsql set search_path = '' as $$
declare
  v_cuenta_id bigint;
begin
  perform privado.limpiar_verificacion_riot(p_perfil_id);

  update public.cuentas_riot c
  set perfil_id = null, verificada_en = null, metodo_verificacion = null
  where c.perfil_id = p_perfil_id
  returning c.id into v_cuenta_id;
  if v_cuenta_id is null then
    return false;
  end if;
  if privado.tiene_inscripcion_activa(null, v_cuenta_id) then
    raise exception 'La cuenta está inscrita en un torneo que no ha terminado';
  end if;

  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes)
  values (p_actor_id, 'desvincular', 'cuentas_riot', v_cuenta_id::text,
    jsonb_build_object('perfil_id', p_perfil_id));
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Puerta de la API: SECURITY INVOKER (D10)
-- ---------------------------------------------------------------------------

create function public.revisar_inscripcion(p_torneo_id bigint, p_equipo_id bigint)
returns table (
  jugador_id uuid, nombre_usuario text, tipo text, rol_juego text,
  rango_id smallint, rango_actualizado_en timestamptz, problema text
)
language sql stable security invoker set search_path = ''
as $$ select * from privado.revisar_inscripcion(p_torneo_id, p_equipo_id); $$;

create function public.inscribir_equipo(p_torneo_id bigint, p_equipo_id bigint)
returns bigint
language sql security invoker set search_path = ''
as $$ select privado.inscribir_equipo(p_torneo_id, p_equipo_id); $$;

create function public.liberar_jugador(
  p_inscripcion_id bigint, p_jugador_id uuid, p_motivo text
) returns void
language sql security invoker set search_path = ''
as $$ select privado.liberar_jugador(p_inscripcion_id, p_jugador_id, p_motivo); $$;

create function public.cancelar_inscripcion(p_inscripcion_id bigint, p_motivo text)
returns void
language sql security invoker set search_path = ''
as $$ select privado.cancelar_inscripcion(p_inscripcion_id, p_motivo); $$;

-- ---------------------------------------------------------------------------
-- Permisos (D13)
-- ---------------------------------------------------------------------------

revoke all on public.inscripciones, public.inscripciones_jugadores
  from public, anon, authenticated, service_role;
grant select on public.inscripciones, public.inscripciones_jugadores
  to anon, authenticated, service_role;

revoke execute on function
  privado.mis_inscripciones(),
  privado.contar_inscritos(bigint),
  privado.exigir_inscripcion_abierta(public.torneos),
  privado.candidatos_inscripcion(bigint, bigint),
  privado.cerrar_inscripciones(bigint, bigint),
  privado.bloquear_inscripcion(bigint),
  privado.tiene_inscripcion_activa(bigint, bigint),
  privado.revisar_inscripcion(bigint, bigint),
  privado.inscribir_equipo(bigint, bigint),
  privado.liberar_jugador(bigint, uuid, text),
  privado.cancelar_inscripcion(bigint, text),
  public.revisar_inscripcion(bigint, bigint),
  public.inscribir_equipo(bigint, bigint),
  public.liberar_jugador(bigint, uuid, text),
  public.cancelar_inscripcion(bigint, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.mis_inscripciones(),
  privado.revisar_inscripcion(bigint, bigint),
  privado.inscribir_equipo(bigint, bigint),
  privado.liberar_jugador(bigint, uuid, text),
  privado.cancelar_inscripcion(bigint, text),
  public.revisar_inscripcion(bigint, bigint),
  public.inscribir_equipo(bigint, bigint),
  public.liberar_jugador(bigint, uuid, text),
  public.cancelar_inscripcion(bigint, text)
to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.inscripciones enable row level security;
alter table public.inscripciones_jugadores enable row level security;

create policy inscripciones_leer_confirmadas on public.inscripciones
  for select to anon using (estado = 'confirmada');
create policy inscripciones_leer on public.inscripciones
  for select to authenticated
  using (
    estado = 'confirmada'
    or id in (select privado.mis_inscripciones())
    or equipo_id in (select privado.equipos_que_capitaneo())
    or (select privado.es_admin())
  );

-- La subconsulta aplica la RLS de inscripciones.
create policy inscripciones_jugadores_leer on public.inscripciones_jugadores
  for select to anon, authenticated
  using (exists (select 1 from public.inscripciones i where i.id = inscripcion_id));
