-- Buscador de duo (roadmap de Carlos, 1 dic 2026).
--
-- - Un jugador publica un anuncio por cuenta de Riot, y por eso uno por
--   servidor: su rol, los roles que busca, si tiene micrófono y una nota. El
--   rango sale de la cuenta.
-- - Supuesto: un anuncio vence a los 7 días de su última publicación, para
--   que la lista no se llene de anuncios viejos. Volver a publicar lo renueva.
-- - Otro jugador se postula con una nota opcional, que puede editar mientras
--   esté pendiente. Quien publicó acepta o rechaza; aceptados, los dos ven el
--   Riot ID y el Discord del otro.
-- - Los anuncios no se borran: se retiran. Así las postulaciones y sus avisos
--   conservan a qué anuncio respondían.
-- - Pendiente: campeones recientes y winrate (clave de producción de Riot).

create table public.anuncios_duo (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.perfiles (id),
  cuenta_riot_id bigint not null references public.cuentas_riot (id),
  rol text not null,
  roles_buscados text[] not null,
  microfono boolean not null,
  nota text,
  vence_en timestamptz not null,
  retirado_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint anuncios_duo_rol_ck
    check (rol in ('top', 'jungla', 'mid', 'adc', 'support', 'fill')),
  constraint anuncios_duo_roles_buscados_ck check (
    cardinality(roles_buscados) between 1 and 6
    and roles_buscados <@ array['top', 'jungla', 'mid', 'adc', 'support', 'fill']),
  constraint anuncios_duo_nota_ck check (
    char_length(nota) between 1 and 500 and nota = btrim(nota))
);
-- Un anuncio activo por cuenta.
create unique index anuncios_duo_cuenta_uk on public.anuncios_duo (cuenta_riot_id)
  where retirado_en is null;
create index anuncios_duo_vigentes_ix on public.anuncios_duo (vence_en desc)
  where retirado_en is null;
create index anuncios_duo_perfil_id_ix on public.anuncios_duo (perfil_id);

create table public.postulaciones_duo (
  id bigint generated always as identity primary key,
  anuncio_id bigint not null references public.anuncios_duo (id),
  perfil_id uuid not null references public.perfiles (id),
  nota text,
  -- cerrada: quien publicó retiró el anuncio antes de responder.
  estado text not null default 'pendiente',
  respondida_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint postulaciones_duo_anuncio_perfil_uk unique (anuncio_id, perfil_id),
  constraint postulaciones_duo_estado_ck
    check (estado in ('pendiente', 'aceptada', 'rechazada', 'retirada', 'cerrada')),
  constraint postulaciones_duo_respondida_ck
    check ((estado in ('aceptada', 'rechazada')) = (respondida_en is not null)),
  constraint postulaciones_duo_nota_ck check (
    char_length(nota) between 1 and 500 and nota = btrim(nota))
);
create index postulaciones_duo_perfil_id_ix on public.postulaciones_duo (perfil_id);

create trigger anuncios_duo_actualizado_en before update on public.anuncios_duo
  for each row execute function privado.fijar_actualizado_en();
create trigger postulaciones_duo_actualizado_en before update on public.postulaciones_duo
  for each row execute function privado.fijar_actualizado_en();

alter table public.notificaciones
  add column postulacion_duo_id bigint references public.postulaciones_duo (id),
  drop constraint notificaciones_tipo_ck,
  drop constraint notificaciones_datos_ck,
  add constraint notificaciones_tipo_ck check (tipo in (
    'riot_vinculada', 'riot_fallida', 'invitacion_equipo', 'inscripcion_torneo',
    'scrim_tomada', 'scrim_confirmada', 'scrim_rechazada', 'scrim_cancelada',
    'partido_listo', 'resultado_reportado', 'partido_en_revision', 'partido_resuelto',
    'premio_pagado', 'partido_apelado', 'partido_apelacion_resuelta',
    'duo_postulacion', 'duo_aceptada', 'duo_rechazada')),
  add constraint notificaciones_datos_ck check (
    (tipo = 'invitacion_equipo') = (invitacion_id is not null)
    and (tipo in ('riot_vinculada', 'riot_fallida')) = (riot_id is not null)
    and (tipo = 'inscripcion_torneo') = (inscripcion_jugador_id is not null)
    and (tipo like 'scrim\_%') = (scrim_id is not null)
    and (tipo like 'partido\_%' or tipo = 'resultado_reportado') = (partido_id is not null)
    and (tipo = 'premio_pagado') = (pago_premio_id is not null)
    and (tipo like 'duo\_%') = (postulacion_duo_id is not null)
  );
create index notificaciones_postulacion_duo_id_ix on public.notificaciones (postulacion_duo_id);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Publica o renueva el anuncio de una cuenta propia.
create function privado.publicar_anuncio_duo(
  p_cuenta_riot_id bigint, p_rol text, p_roles_buscados text[], p_microfono boolean,
  p_nota text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
  v_anuncio_id bigint;
begin
  perform 1 from public.cuentas_riot c
  where c.id = p_cuenta_riot_id and c.perfil_id = v_perfil_id
  for share;
  if not found then
    raise exception 'Esa cuenta de Riot no es tuya';
  end if;

  update public.anuncios_duo a set
    rol = p_rol, roles_buscados = p_roles_buscados, microfono = p_microfono,
    nota = nullif(btrim(p_nota), ''), vence_en = now() + interval '7 days'
  where a.cuenta_riot_id = p_cuenta_riot_id and a.retirado_en is null
  returning a.id into v_anuncio_id;
  if v_anuncio_id is null then
    insert into public.anuncios_duo
      (perfil_id, cuenta_riot_id, rol, roles_buscados, microfono, nota, vence_en)
    values (v_perfil_id, p_cuenta_riot_id, p_rol, p_roles_buscados, p_microfono,
      nullif(btrim(p_nota), ''), now() + interval '7 days')
    returning id into v_anuncio_id;
  end if;
  return v_anuncio_id;
end;
$$;

-- Retira anuncios y cierra sus postulaciones pendientes.
create function privado.cerrar_anuncios_duo(p_anuncios bigint[]) returns void
language sql set search_path = '' as $$
  update public.anuncios_duo a set retirado_en = now()
  where a.id = any (p_anuncios) and a.retirado_en is null;
  update public.postulaciones_duo p set estado = 'cerrada'
  where p.anuncio_id = any (p_anuncios) and p.estado = 'pendiente';
$$;

create function privado.retirar_anuncio_duo(p_anuncio_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  perform 1 from public.anuncios_duo a
  where a.id = p_anuncio_id and a.perfil_id = v_perfil_id and a.retirado_en is null
  for update;
  if not found then
    raise exception 'No tienes ese anuncio';
  end if;
  perform privado.cerrar_anuncios_duo(array[p_anuncio_id]);
end;
$$;

-- Se postula o edita su nota mientras siga pendiente. Una retirada se puede
-- volver a enviar.
create function privado.postular_duo(p_anuncio_id bigint, p_nota text default null)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_anuncio public.anuncios_duo;
  v_postulacion public.postulaciones_duo;
begin
  select * into v_anuncio from public.anuncios_duo a
  where a.id = p_anuncio_id and a.retirado_en is null and a.vence_en > now()
  for share;
  if not found then
    raise exception 'El anuncio ya no está disponible';
  end if;
  if v_anuncio.perfil_id = v_perfil_id then
    raise exception 'No puedes postularte a tu anuncio';
  end if;

  select * into v_postulacion from public.postulaciones_duo p
  where p.anuncio_id = p_anuncio_id and p.perfil_id = v_perfil_id
  for update;
  if not found then
    insert into public.postulaciones_duo (anuncio_id, perfil_id, nota)
    values (p_anuncio_id, v_perfil_id, nullif(btrim(p_nota), ''))
    returning * into v_postulacion;
  elsif v_postulacion.estado in ('pendiente', 'retirada') then
    update public.postulaciones_duo p
    set nota = nullif(btrim(p_nota), ''), estado = 'pendiente'
    where p.id = v_postulacion.id;
    -- Editar la nota no vuelve a avisar.
    if v_postulacion.estado = 'pendiente' then
      return v_postulacion.id;
    end if;
  else
    raise exception 'La postulación ya no está pendiente';
  end if;

  perform privado.exigir_perfil_activo(v_anuncio.perfil_id);
  insert into public.notificaciones (perfil_id, tipo, postulacion_duo_id)
  values (v_anuncio.perfil_id, 'duo_postulacion', v_postulacion.id);
  return v_postulacion.id;
end;
$$;

create function privado.retirar_postulacion_duo(p_postulacion_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
begin
  update public.postulaciones_duo p set estado = 'retirada'
  where p.id = p_postulacion_id and p.perfil_id = v_perfil_id and p.estado = 'pendiente';
  if not found then
    raise exception 'No tienes esa postulación pendiente';
  end if;
end;
$$;

create function privado.responder_postulacion_duo(p_postulacion_id bigint, p_aceptar boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_postulacion public.postulaciones_duo;
begin
  select p.* into v_postulacion
  from public.postulaciones_duo p
  join public.anuncios_duo a on a.id = p.anuncio_id
  where p.id = p_postulacion_id and a.perfil_id = v_perfil_id
  for update of p;
  if not found then
    raise exception 'Solo quien publicó responde';
  end if;
  if v_postulacion.estado <> 'pendiente' then
    raise exception 'La postulación ya no está pendiente';
  end if;

  update public.postulaciones_duo p set
    estado = case when p_aceptar then 'aceptada' else 'rechazada' end,
    respondida_en = now()
  where p.id = p_postulacion_id;

  perform privado.exigir_perfil_activo(v_postulacion.perfil_id);
  insert into public.notificaciones (perfil_id, tipo, postulacion_duo_id)
  values (v_postulacion.perfil_id,
    case when p_aceptar then 'duo_aceptada' else 'duo_rechazada' end, p_postulacion_id);
end;
$$;

-- El otro jugador de una postulación aceptada: usuario, Riot ID en el
-- servidor del anuncio y Discord. A los demás no les devuelve nada.
create function privado.contacto_duo(p_postulacion_id bigint)
returns table (nombre_usuario text, riot_id text, discord_usuario text, discord_id text)
language sql stable security definer set search_path = '' as $$
  select p.nombre_usuario, c.nombre_juego || '#' || c.etiqueta,
    i.identity_data ->> 'full_name', i.provider_id
  from public.postulaciones_duo po
  join public.anuncios_duo a on a.id = po.anuncio_id
  join public.cuentas_riot ca on ca.id = a.cuenta_riot_id
  cross join lateral (
    select case (select auth.uid())
      when a.perfil_id then po.perfil_id
      when po.perfil_id then a.perfil_id
    end as perfil_id
  ) o
  join public.perfiles p on p.id = o.perfil_id and p.anonimizado_en is null
  left join public.cuentas_riot c on c.perfil_id = p.id and c.region = ca.region
  left join auth.identities i on i.user_id = p.id and i.provider = 'discord'
  where po.id = p_postulacion_id and po.estado = 'aceptada';
$$;

create function public.publicar_anuncio_duo(
  p_cuenta_riot_id bigint, p_rol text, p_roles_buscados text[], p_microfono boolean,
  p_nota text default null
) returns bigint
language sql security invoker set search_path = ''
as $$
  select privado.publicar_anuncio_duo(
    p_cuenta_riot_id, p_rol, p_roles_buscados, p_microfono, p_nota);
$$;

create function public.retirar_anuncio_duo(p_anuncio_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.retirar_anuncio_duo(p_anuncio_id); $$;

create function public.postular_duo(p_anuncio_id bigint, p_nota text default null)
returns bigint
language sql security invoker set search_path = ''
as $$ select privado.postular_duo(p_anuncio_id, p_nota); $$;

create function public.retirar_postulacion_duo(p_postulacion_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.retirar_postulacion_duo(p_postulacion_id); $$;

create function public.responder_postulacion_duo(p_postulacion_id bigint, p_aceptar boolean)
returns void
language sql security invoker set search_path = ''
as $$ select privado.responder_postulacion_duo(p_postulacion_id, p_aceptar); $$;

create function public.contacto_duo(p_postulacion_id bigint)
returns table (nombre_usuario text, riot_id text, discord_usuario text, discord_id text)
language sql stable security invoker set search_path = ''
as $$ select * from privado.contacto_duo(p_postulacion_id); $$;

-- ---------------------------------------------------------------------------
-- Desvincular una cuenta retira su anuncio; anonimizar retira los anuncios y
-- borra las notas, que identifican a la persona.
-- ---------------------------------------------------------------------------

create function privado.retirar_anuncios_cuenta() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform privado.cerrar_anuncios_duo(array(
    select a.id from public.anuncios_duo a
    where a.cuenta_riot_id = new.id and a.retirado_en is null));
  return new;
end;
$$;

create trigger cuentas_riot_retirar_anuncios_duo after update of perfil_id on public.cuentas_riot
  for each row when (old.perfil_id is distinct from new.perfil_id)
  execute function privado.retirar_anuncios_cuenta();

create function privado.limpiar_duo_anonimizado() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform privado.cerrar_anuncios_duo(array(
    select a.id from public.anuncios_duo a
    where a.perfil_id = new.id and a.retirado_en is null));
  update public.anuncios_duo a set nota = null
  where a.perfil_id = new.id and a.nota is not null;
  update public.postulaciones_duo p set
    nota = null,
    estado = case when p.estado = 'pendiente' then 'retirada' else p.estado end
  where p.perfil_id = new.id;
  return new;
end;
$$;

create trigger perfiles_limpiar_duo after update of anonimizado_en on public.perfiles
  for each row when (new.anonimizado_en is not null and old.anonimizado_en is null)
  execute function privado.limpiar_duo_anonimizado();

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.anuncios_duo enable row level security;
alter table public.postulaciones_duo enable row level security;
create policy anuncios_duo_leer on public.anuncios_duo
  for select to anon, authenticated using (true);
-- Cada postulación la ven quien se postuló y quien publicó el anuncio.
create policy postulaciones_duo_leer on public.postulaciones_duo
  for select to authenticated using (
    perfil_id = (select auth.uid())
    or anuncio_id in (
      select a.id from public.anuncios_duo a where a.perfil_id = (select auth.uid())));
revoke all on public.anuncios_duo, public.postulaciones_duo
  from public, anon, authenticated, service_role;
grant select on public.anuncios_duo to anon, authenticated, service_role;
grant select on public.postulaciones_duo to authenticated, service_role;

revoke execute on function
  privado.publicar_anuncio_duo(bigint, text, text[], boolean, text),
  privado.cerrar_anuncios_duo(bigint[]),
  privado.retirar_anuncio_duo(bigint),
  privado.postular_duo(bigint, text),
  privado.retirar_postulacion_duo(bigint),
  privado.responder_postulacion_duo(bigint, boolean),
  privado.contacto_duo(bigint),
  privado.retirar_anuncios_cuenta(),
  privado.limpiar_duo_anonimizado(),
  public.publicar_anuncio_duo(bigint, text, text[], boolean, text),
  public.retirar_anuncio_duo(bigint),
  public.postular_duo(bigint, text),
  public.retirar_postulacion_duo(bigint),
  public.responder_postulacion_duo(bigint, boolean),
  public.contacto_duo(bigint)
from public, anon, authenticated, service_role;

grant execute on function
  privado.publicar_anuncio_duo(bigint, text, text[], boolean, text),
  privado.retirar_anuncio_duo(bigint),
  privado.postular_duo(bigint, text),
  privado.retirar_postulacion_duo(bigint),
  privado.responder_postulacion_duo(bigint, boolean),
  privado.contacto_duo(bigint),
  public.publicar_anuncio_duo(bigint, text, text[], boolean, text),
  public.retirar_anuncio_duo(bigint),
  public.postular_duo(bigint, text),
  public.retirar_postulacion_duo(bigint),
  public.responder_postulacion_duo(bigint, boolean),
  public.contacto_duo(bigint)
to authenticated;
