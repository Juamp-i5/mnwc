-- Fase 2, premios: pago manual al capitán, con comprobante y verificación de
-- un admin (D9, S20, S24).

-- ---------------------------------------------------------------------------
-- Tabla
-- ---------------------------------------------------------------------------

-- Para la FK compuesta: el premio es del mismo torneo que la inscripción.
alter table public.premios_torneo
  add constraint premios_torneo_id_torneo_uk unique (id, torneo_id);

create table public.pagos_premios (
  id bigint generated always as identity primary key,
  torneo_id bigint not null,
  premio_torneo_id bigint not null,
  inscripcion_id bigint not null,
  -- El capitán al inscribirse [S20].
  beneficiario_id uuid not null references public.perfiles (id),
  monto_centavos bigint not null,
  moneda text not null default 'USD',
  estado text not null default 'pendiente',
  comprobante_ruta text,
  pagado_en timestamptz,
  pagado_por uuid references public.perfiles (id),
  verificado_en timestamptz,
  verificado_por uuid references public.perfiles (id),
  anulado_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint pagos_premios_premio_fk foreign key (premio_torneo_id, torneo_id)
    references public.premios_torneo (id, torneo_id),
  constraint pagos_premios_inscripcion_fk foreign key (inscripcion_id, torneo_id)
    references public.inscripciones (id, torneo_id),
  constraint pagos_premios_monto_ck check (monto_centavos > 0),
  constraint pagos_premios_moneda_ck check (moneda in ('USD')),
  constraint pagos_premios_estado_ck
    check (estado in ('pendiente', 'pagado', 'verificado', 'anulado')),
  -- coalesce: un CHECK que da nulo se acepta.
  constraint pagos_premios_pagado_ck check (coalesce(
    (estado in ('pagado', 'verificado')) = (pagado_en is not null)
    and (pagado_en is null) = (pagado_por is null)
    and (pagado_en is null or comprobante_ruta is not null), false)),
  constraint pagos_premios_verificado_ck check (coalesce(
    (estado = 'verificado') = (verificado_en is not null)
    and (verificado_en is null) = (verificado_por is null), false)),
  constraint pagos_premios_anulado_ck
    check ((estado = 'anulado') = (anulado_en is not null)),
  -- Carpeta del pago en el bucket privado comprobantes.
  constraint pagos_premios_comprobante_ck check (
    comprobante_ruta ~ ('^' || id::text
      || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp|pdf)$'))
);
-- Un pago vivo por premio; uno anulado deja lugar a otro.
create unique index pagos_premios_premio_uk
  on public.pagos_premios (premio_torneo_id) where estado <> 'anulado';
create index pagos_premios_premio_ix on public.pagos_premios (premio_torneo_id, torneo_id);
create index pagos_premios_inscripcion_ix on public.pagos_premios (inscripcion_id, torneo_id);
create index pagos_premios_beneficiario_ix on public.pagos_premios (beneficiario_id);
create index pagos_premios_pagado_por_ix on public.pagos_premios (pagado_por);
create index pagos_premios_verificado_por_ix on public.pagos_premios (verificado_por);

create trigger pagos_premios_actualizado_en before update on public.pagos_premios
  for each row execute function privado.fijar_actualizado_en();

alter table public.notificaciones
  add column pago_premio_id bigint references public.pagos_premios (id),
  drop constraint notificaciones_tipo_ck,
  drop constraint notificaciones_datos_ck,
  add constraint notificaciones_tipo_ck check (tipo in (
    'riot_vinculada', 'riot_fallida', 'invitacion_equipo', 'inscripcion_torneo',
    'scrim_tomada', 'scrim_confirmada', 'scrim_rechazada', 'scrim_cancelada',
    'partido_listo', 'resultado_reportado', 'partido_en_revision', 'partido_resuelto',
    'premio_pagado')),
  add constraint notificaciones_datos_ck check (
    (tipo = 'invitacion_equipo') = (invitacion_id is not null)
    and (tipo in ('riot_vinculada', 'riot_fallida')) = (riot_id is not null)
    and (tipo = 'inscripcion_torneo') = (inscripcion_jugador_id is not null)
    and (tipo like 'scrim\_%') = (scrim_id is not null)
    and (tipo like 'partido\_%' or tipo = 'resultado_reportado') = (partido_id is not null)
    and (tipo = 'premio_pagado') = (pago_premio_id is not null)
  );
create index notificaciones_pago_premio_id_ix on public.notificaciones (pago_premio_id);

-- ---------------------------------------------------------------------------
-- Fijar los premios al finalizar (D9)
-- ---------------------------------------------------------------------------

-- La bolsa fija o el porcentaje de las cuotas confirmadas, sin comisión. Cada
-- lugar recibe su porcentaje redondeado hacia abajo; los centavos que sobran,
-- el 1.º. Requiere el torneo bloqueado y los lugares guardados.
create function privado.crear_premios(p_torneo_id bigint) returns void
language plpgsql set search_path = '' as $$
declare
  v_torneo public.torneos;
  v_bolsa bigint;
begin
  select t.* into v_torneo from public.torneos t where t.id = p_torneo_id;
  v_bolsa := case v_torneo.tipo_bolsa
    when 'fija' then v_torneo.bolsa_fija_centavos
    else v_torneo.cuota_centavos * privado.contar_inscritos(p_torneo_id)
      * v_torneo.bolsa_variable_pb / 10000
  end;
  if v_bolsa <= 0 then
    return;
  end if;

  -- No hay empates en un lugar con premio [S23].
  if exists (
    select 1 from public.premios_torneo pr
    join public.inscripciones i
      on i.torneo_id = pr.torneo_id and i.lugar = pr.lugar and i.estado = 'confirmada'
    where pr.torneo_id = p_torneo_id
    group by pr.id having count(*) > 1
  ) then
    raise exception 'Hay un empate en un lugar con premio; desempátalo';
  end if;

  with montos as (
    select pr.id, pr.lugar, v_bolsa * pr.porcentaje_pb / 10000 as monto
    from public.premios_torneo pr where pr.torneo_id = p_torneo_id
  ),
  sobrante as (
    select v_bolsa - sum(m.monto) as centavos, min(m.lugar) as primero from montos m
  )
  insert into public.pagos_premios
    (torneo_id, premio_torneo_id, inscripcion_id, beneficiario_id, monto_centavos, moneda)
  select p_torneo_id, m.id, i.id, i.capitan_id,
    m.monto + case when m.lugar = s.primero then s.centavos else 0 end, v_torneo.moneda
  from montos m
  cross join sobrante s
  join public.inscripciones i
    on i.torneo_id = p_torneo_id and i.estado = 'confirmada' and i.lugar = m.lugar
  where m.monto + case when m.lugar = s.primero then s.centavos else 0 end > 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pagado, verificado y anulado: solo admins, auditados [S24]
-- ---------------------------------------------------------------------------

create function privado.bloquear_pago_premio(p_pago_id bigint) returns public.pagos_premios
language plpgsql set search_path = '' as $$
declare
  v_pago public.pagos_premios;
begin
  select pp.* into v_pago from public.pagos_premios pp where pp.id = p_pago_id for update;
  if not found then
    raise exception 'El premio no existe';
  end if;
  return v_pago;
end;
$$;

create function privado.auditar_pago_premio(
  p_admin_id uuid, p_accion text, p_antes public.pagos_premios, p_motivo text
) returns void
language sql set search_path = '' as $$
  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, despues, motivo)
  select p_admin_id, p_accion, 'pagos_premios', p_antes.id::text, to_jsonb(p_antes),
    to_jsonb(pp), p_motivo
  from public.pagos_premios pp where pp.id = p_antes.id;
$$;

-- El comprobante lo sube antes el admin a comprobantes/<pago>/.
create function privado.marcar_premio_pagado(p_pago_id bigint, p_comprobante_ruta text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.pagos_premios := privado.bloquear_pago_premio(p_pago_id);
begin
  if v_antes.estado <> 'pendiente' then
    raise exception 'Solo se marca pagado un premio pendiente';
  end if;
  if p_comprobante_ruta is null then
    raise exception 'Sube el comprobante del pago';
  end if;

  update public.pagos_premios pp set estado = 'pagado', comprobante_ruta = p_comprobante_ruta,
    pagado_en = now(), pagado_por = v_admin_id
  where pp.id = p_pago_id;
  insert into public.notificaciones (perfil_id, tipo, pago_premio_id)
  select v_antes.beneficiario_id, 'premio_pagado', p_pago_id
  from public.perfiles p where p.id = v_antes.beneficiario_id and p.anonimizado_en is null;
  perform privado.auditar_pago_premio(v_admin_id, 'marcar_premio_pagado', v_antes, null);
end;
$$;

create function privado.verificar_premio(p_pago_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.pagos_premios := privado.bloquear_pago_premio(p_pago_id);
begin
  if v_antes.estado <> 'pagado' then
    raise exception 'Solo se verifica un premio pagado';
  end if;
  update public.pagos_premios pp set estado = 'verificado', verificado_en = now(),
    verificado_por = v_admin_id
  where pp.id = p_pago_id;
  perform privado.auditar_pago_premio(v_admin_id, 'verificar_premio', v_antes, null);
end;
$$;

create function privado.anular_premio(p_pago_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_admin();
  v_antes public.pagos_premios;
begin
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  v_antes := privado.bloquear_pago_premio(p_pago_id);
  if v_antes.estado = 'verificado' then
    raise exception 'Un premio verificado no se anula';
  end if;
  if v_antes.estado = 'anulado' then
    raise exception 'El premio ya está anulado';
  end if;
  update public.pagos_premios pp set estado = 'anulado', anulado_en = now()
  where pp.id = p_pago_id;
  perform privado.auditar_pago_premio(v_admin_id, 'anular_premio', v_antes, btrim(p_motivo));
end;
$$;

-- ---------------------------------------------------------------------------
-- Finalizar: ahora también fija los premios
-- ---------------------------------------------------------------------------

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
  -- Con los lugares guardados, se fijan los premios.
  perform privado.crear_premios(p_torneo_id);
  update public.torneos t set estado = 'finalizado'
  where t.id = p_torneo_id
  returning t.* into v_despues;
  perform privado.auditar_torneo(
    v_admin_id, 'finalizar_torneo', p_torneo_id, v_antes, v_despues, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage: bucket privado de comprobantes
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

-- Sube el admin, en la carpeta de un pago y con un nombre nuevo. Leen el
-- admin y el beneficiario. Sin UPDATE ni DELETE: son evidencia.
create policy comprobantes_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'comprobantes'
    and (select privado.es_admin())
    and name ~ '^[0-9]+/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp|pdf)$'
    and (storage.foldername(name))[1] in (select pp.id::text from public.pagos_premios pp)
  );
create policy comprobantes_ver on storage.objects
  for select to authenticated
  using (
    bucket_id = 'comprobantes'
    and (
      (select privado.es_admin())
      or (storage.foldername(name))[1] in (
        select pp.id::text from public.pagos_premios pp
        where pp.beneficiario_id = (select auth.uid()))
    )
  );

-- ---------------------------------------------------------------------------
-- Puerta de la API, permisos y RLS (D10, D13)
-- ---------------------------------------------------------------------------

create function public.marcar_premio_pagado(p_pago_id bigint, p_comprobante_ruta text)
returns void
language sql security invoker set search_path = ''
as $$ select privado.marcar_premio_pagado(p_pago_id, p_comprobante_ruta); $$;

create function public.verificar_premio(p_pago_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.verificar_premio(p_pago_id); $$;

create function public.anular_premio(p_pago_id bigint, p_motivo text) returns void
language sql security invoker set search_path = ''
as $$ select privado.anular_premio(p_pago_id, p_motivo); $$;

revoke all on public.pagos_premios from public, anon, authenticated, service_role;
grant select on public.pagos_premios to authenticated, service_role;

revoke execute on function
  privado.crear_premios(bigint),
  privado.bloquear_pago_premio(bigint),
  privado.auditar_pago_premio(uuid, text, public.pagos_premios, text),
  privado.marcar_premio_pagado(bigint, text),
  privado.verificar_premio(bigint),
  privado.anular_premio(bigint, text),
  public.marcar_premio_pagado(bigint, text),
  public.verificar_premio(bigint),
  public.anular_premio(bigint, text)
from public, anon, authenticated, service_role;
grant execute on function
  privado.marcar_premio_pagado(bigint, text),
  privado.verificar_premio(bigint),
  privado.anular_premio(bigint, text),
  public.marcar_premio_pagado(bigint, text),
  public.verificar_premio(bigint),
  public.anular_premio(bigint, text)
to authenticated;

alter table public.pagos_premios enable row level security;

-- El capitán ve los que cobra; el admin, todos.
create policy pagos_premios_leer on public.pagos_premios
  for select to authenticated
  using (beneficiario_id = (select auth.uid()) or (select privado.es_admin()));
