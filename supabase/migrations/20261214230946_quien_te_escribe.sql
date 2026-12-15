-- Quién te escribe (decidido con Carlos, 12 dic 2026). Cada jugador elige si
-- acepta mensajes directos de todos o solo de quienes tienen relación con él.
-- Supuestos: «todos» por defecto; relación es estar hoy en el mismo equipo,
-- administrar los dos equipos de una scrim confirmada o jugada, un duo
-- aceptado, o una invitación a un equipo que tú le mandaste o que aceptaste
-- (invitar a alguien no te deja escribirle).
-- Vale también para una conversación que ya existía, salvo para contestarle a
-- quien ya te escribió en ella.
--
-- La preferencia es privada: va en su propia tabla, que solo lee su dueño. Sin
-- fila, es «todos».

create table public.preferencias_mensajes (
  perfil_id uuid primary key references public.perfiles (id),
  mensajes_directos text not null,
  actualizado_en timestamptz not null default now(),
  constraint preferencias_mensajes_directos_ck
    check (mensajes_directos in ('todos', 'relacionados'))
);

alter table public.preferencias_mensajes enable row level security;
revoke all on public.preferencias_mensajes from public, anon, authenticated, service_role;
-- update de perfil_id: el upsert de la API lo reescribe con el mismo valor; la
-- política exige que sea el propio.
grant select, insert, update (perfil_id, mensajes_directos, actualizado_en)
  on public.preferencias_mensajes to authenticated;
grant select on public.preferencias_mensajes to service_role;

create policy preferencias_mensajes_leer_propia on public.preferencias_mensajes
  for select to authenticated using (perfil_id = (select auth.uid()));
create policy preferencias_mensajes_crear_propia on public.preferencias_mensajes
  for insert to authenticated with check (perfil_id = (select auth.uid()));
create policy preferencias_mensajes_editar_propia on public.preferencias_mensajes
  for update to authenticated
  using (perfil_id = (select auth.uid()))
  with check (perfil_id = (select auth.uid()));

-- Si p_uno le puede escribir a p_otro por tener relación. No es simétrica: una
-- invitación solo abre el camino a quien la recibió, salvo que se acepte.
create function privado.tienen_relacion(p_uno uuid, p_otro uuid) returns boolean
language sql stable set search_path = '' as $$
  select
    -- Hoy en el mismo equipo.
    exists (
      select 1 from public.jugadores_equipos j1
      join public.jugadores_equipos j2 on j2.equipo_id = j1.equipo_id
      where j1.perfil_id = p_uno and j2.perfil_id = p_otro
        and j1.salida_en is null and j2.salida_en is null
    )
    -- Administran los dos equipos de una scrim que el anfitrión confirmó.
    -- Tomada no basta: cualquiera la toma y la suelta, como invitar y cancelar.
    -- Para coordinar antes de confirmar está el chat de la scrim.
    or exists (
      select 1 from public.scrims s
      join public.jugadores_equipos j1
        on j1.equipo_id in (s.equipo_anfitrion_id, s.equipo_rival_id)
      join public.jugadores_equipos j2
        on j2.equipo_id in (s.equipo_anfitrion_id, s.equipo_rival_id)
        and j2.equipo_id <> j1.equipo_id
      where s.estado in ('confirmada', 'jugada')
        and j1.perfil_id = p_uno and j2.perfil_id = p_otro
        and j1.cargo is not null and j2.cargo is not null
        and j1.salida_en is null and j2.salida_en is null
    )
    -- Un duo aceptado.
    or exists (
      select 1 from public.postulaciones_duo p
      join public.anuncios_duo a on a.id = p.anuncio_id
      where p.estado = 'aceptada'
        and ((p.perfil_id = p_uno and a.perfil_id = p_otro)
          or (p.perfil_id = p_otro and a.perfil_id = p_uno))
    )
    -- Una invitación que p_otro le mandó a p_uno, o que se aceptó. Invitar no
    -- basta: cualquiera crea un equipo, invita y cancela.
    or exists (
      select 1 from public.invitaciones_equipos i
      where (i.perfil_id = p_uno and i.creado_por = p_otro)
         or (i.perfil_id = p_otro and i.creado_por = p_uno and i.estado = 'aceptada')
    );
$$;

-- Falla si p_destino solo acepta mensajes de quienes tienen relación con él,
-- p_autor no la tiene y p_destino no le ha escrito antes en su conversación.
create function privado.exigir_permiso_mensaje(p_autor uuid, p_destino uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if coalesce((select pm.mensajes_directos from public.preferencias_mensajes pm
      where pm.perfil_id = p_destino), 'todos') = 'relacionados'
    and not privado.tienen_relacion(p_autor, p_destino)
    and not exists (
      select 1 from public.conversaciones c
      join public.mensajes m on m.conversacion_id = c.id
      where c.perfil_a_id = least(p_autor, p_destino)
        and c.perfil_b_id = greatest(p_autor, p_destino)
        and m.autor_id = p_destino
    ) then
    raise exception 'Este jugador solo recibe mensajes de quienes tienen relación con él';
  end if;
end;
$$;

-- create or replace conserva los permisos de las funciones.

create or replace function privado.abrir_conversacion_directa(p_nombre_usuario text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := privado.bloquear_perfil_propio();
  v_otro uuid := privado.perfil_por_nombre(p_nombre_usuario);
  v_id bigint;
begin
  if v_otro = v_yo then
    raise exception 'No puedes escribirte a ti mismo';
  end if;
  if privado.hay_bloqueo(v_yo, v_otro) then
    raise exception 'No puedes escribirle a este jugador';
  end if;
  perform privado.exigir_permiso_mensaje(v_yo, v_otro);
  insert into public.conversaciones (tipo, perfil_a_id, perfil_b_id)
  values ('directa', least(v_yo, v_otro), greatest(v_yo, v_otro))
  on conflict (perfil_a_id, perfil_b_id) do nothing;
  select c.id into v_id from public.conversaciones c
  where c.perfil_a_id = least(v_yo, v_otro) and c.perfil_b_id = greatest(v_yo, v_otro);
  return v_id;
end;
$$;

create or replace function privado.enviar_mensaje(p_conversacion_id bigint, p_texto text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  -- Bloquear el perfil propio ordena sus envíos: el límite cuenta bien.
  v_yo uuid := privado.bloquear_perfil_propio();
  v_conversacion public.conversaciones;
  v_id bigint;
begin
  select * into v_conversacion from public.conversaciones c
  where c.id = p_conversacion_id and c.id in (select privado.mis_conversaciones());
  if v_conversacion.id is null then
    raise exception 'La conversación no existe';
  end if;
  if v_conversacion.tipo = 'directa'
    and privado.hay_bloqueo(v_conversacion.perfil_a_id, v_conversacion.perfil_b_id) then
    raise exception 'No puedes escribirle a este jugador';
  end if;
  -- Abrir ya no encuentra a una cuenta anonimizada; esto cubre la conversación
  -- que ya existía, que se sigue leyendo.
  if v_conversacion.tipo = 'directa' and exists (
    select 1 from public.perfiles p
    where p.id in (v_conversacion.perfil_a_id, v_conversacion.perfil_b_id)
      and p.id <> v_yo and p.anonimizado_en is not null
  ) then
    raise exception 'Esta cuenta ya no existe';
  end if;
  if v_conversacion.tipo = 'directa' then
    perform privado.exigir_permiso_mensaje(v_yo,
      case when v_conversacion.perfil_a_id = v_yo then v_conversacion.perfil_b_id
           else v_conversacion.perfil_a_id end);
  end if;
  if (select count(*) from public.mensajes m
      where m.autor_id = v_yo and m.creado_en > now() - interval '1 minute') >= 20 then
    raise exception 'Vas muy rápido; espera un momento';
  end if;

  insert into public.mensajes (conversacion_id, autor_id, texto)
  values (p_conversacion_id, v_yo, btrim(p_texto))
  returning id into v_id;
  update public.conversaciones c set ultimo_mensaje_en = now() where c.id = p_conversacion_id;
  insert into public.lecturas_conversacion (conversacion_id, perfil_id, leido_hasta_id)
  values (p_conversacion_id, v_yo, v_id)
  on conflict (conversacion_id, perfil_id) do update set leido_hasta_id = excluded.leido_hasta_id;
  return v_id;
end;
$$;

revoke execute on function
  privado.tienen_relacion(uuid, uuid),
  privado.exigir_permiso_mensaje(uuid, uuid)
from public, anon, authenticated, service_role;
