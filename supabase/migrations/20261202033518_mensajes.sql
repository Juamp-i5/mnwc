-- Mensajes (roadmap de Carlos, 30 nov 2026; decidido 1 dic 2026).
--
-- Tres tipos de conversación:
-- - directa: entre dos jugadores. Si uno bloqueó al otro, no se escriben.
-- - equipo: una por equipo; la ven y escriben sus miembros activos.
-- - scrim: una por scrim tomada, confirmada o jugada; entre quienes
--   administran a los dos equipos (propietario y managers).
-- Los mensajes no se editan ni se borran. Sin aviso por mensaje: el
-- encabezado cuenta las conversaciones con mensajes sin leer.
-- Límite contra el spam: 20 mensajes por minuto por jugador.

create table public.conversaciones (
  id bigint generated always as identity primary key,
  tipo text not null,
  -- Directa: los dos jugadores, el menor primero, para que haya una sola.
  perfil_a_id uuid references public.perfiles (id),
  perfil_b_id uuid references public.perfiles (id),
  equipo_id bigint references public.equipos (id),
  scrim_id bigint references public.scrims (id),
  ultimo_mensaje_en timestamptz,
  creado_en timestamptz not null default now(),
  constraint conversaciones_tipo_ck check (tipo in ('directa', 'equipo', 'scrim')),
  constraint conversaciones_datos_ck check (
    (tipo = 'directa') = (perfil_a_id is not null and perfil_b_id is not null)
    and (tipo = 'equipo') = (equipo_id is not null)
    and (tipo = 'scrim') = (scrim_id is not null)
  ),
  constraint conversaciones_orden_ck check (perfil_a_id < perfil_b_id),
  constraint conversaciones_directa_uk unique (perfil_a_id, perfil_b_id),
  constraint conversaciones_equipo_uk unique (equipo_id),
  constraint conversaciones_scrim_uk unique (scrim_id)
);
create index conversaciones_perfil_b_id_ix on public.conversaciones (perfil_b_id);

create table public.mensajes (
  id bigint generated always as identity primary key,
  conversacion_id bigint not null references public.conversaciones (id),
  autor_id uuid not null references public.perfiles (id),
  texto text not null,
  creado_en timestamptz not null default now(),
  constraint mensajes_texto_ck check (
    char_length(texto) between 1 and 2000 and texto = btrim(texto))
);
-- La conversación en orden y el límite por minuto.
create index mensajes_conversacion_id_ix on public.mensajes (conversacion_id, id);
create index mensajes_autor_id_ix on public.mensajes (autor_id, creado_en);

create trigger mensajes_sin_cambios before update or delete on public.mensajes
  for each row execute function privado.impedir_cambios();

-- Hasta qué mensaje leyó cada quien cada conversación.
create table public.lecturas_conversacion (
  conversacion_id bigint not null references public.conversaciones (id),
  perfil_id uuid not null references public.perfiles (id),
  leido_hasta_id bigint not null,
  primary key (conversacion_id, perfil_id)
);
create index lecturas_conversacion_perfil_id_ix on public.lecturas_conversacion (perfil_id);

create table public.bloqueos (
  perfil_id uuid not null references public.perfiles (id),
  bloqueado_id uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  primary key (perfil_id, bloqueado_id),
  constraint bloqueos_distintos_ck check (perfil_id <> bloqueado_id)
);
create index bloqueos_bloqueado_id_ix on public.bloqueos (bloqueado_id);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Las conversaciones que el usuario puede leer y escribir.
create function privado.mis_conversaciones() returns setof bigint
language sql stable security definer set search_path = '' as $$
  select c.id
  from public.conversaciones c
  where (c.tipo = 'directa' and (select auth.uid()) in (c.perfil_a_id, c.perfil_b_id))
    or (c.tipo = 'equipo' and c.equipo_id in (select privado.mis_equipos()))
    or (c.tipo = 'scrim' and exists (
      select 1 from public.scrims s
      where s.id = c.scrim_id
        and s.estado in ('tomada', 'confirmada', 'jugada')
        and (s.equipo_anfitrion_id in (select privado.equipos_que_capitaneo())
          or s.equipo_rival_id in (select privado.equipos_que_capitaneo()))
    ));
$$;

create function privado.hay_bloqueo(p_uno uuid, p_otro uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.bloqueos b
    where (b.perfil_id = p_uno and b.bloqueado_id = p_otro)
      or (b.perfil_id = p_otro and b.bloqueado_id = p_uno)
  );
$$;

create function privado.perfil_por_nombre(p_nombre_usuario text) returns uuid
language plpgsql stable set search_path = '' as $$
declare
  v_perfil_id uuid;
begin
  select p.id into v_perfil_id from public.perfiles p
  where lower(p.nombre_usuario) = lower(btrim(p_nombre_usuario)) and p.anonimizado_en is null;
  if v_perfil_id is null then
    raise exception 'No existe un jugador con ese nombre de usuario';
  end if;
  return v_perfil_id;
end;
$$;

create function privado.abrir_conversacion_directa(p_nombre_usuario text) returns bigint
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
  insert into public.conversaciones (tipo, perfil_a_id, perfil_b_id)
  values ('directa', least(v_yo, v_otro), greatest(v_yo, v_otro))
  on conflict (perfil_a_id, perfil_b_id) do nothing;
  select c.id into v_id from public.conversaciones c
  where c.perfil_a_id = least(v_yo, v_otro) and c.perfil_b_id = greatest(v_yo, v_otro);
  return v_id;
end;
$$;

create function privado.abrir_conversacion_equipo(p_equipo_id bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  perform privado.exigir_perfil();
  if p_equipo_id not in (select privado.mis_equipos()) then
    raise exception 'Solo los miembros del equipo usan su chat' using errcode = '42501';
  end if;
  insert into public.conversaciones (tipo, equipo_id) values ('equipo', p_equipo_id)
  on conflict (equipo_id) do nothing;
  select c.id into v_id from public.conversaciones c where c.equipo_id = p_equipo_id;
  return v_id;
end;
$$;

create function privado.abrir_conversacion_scrim(p_scrim_id bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  perform privado.exigir_perfil();
  perform 1 from public.scrims s
  where s.id = p_scrim_id
    and s.estado in ('tomada', 'confirmada', 'jugada')
    and (s.equipo_anfitrion_id in (select privado.equipos_que_capitaneo())
      or s.equipo_rival_id in (select privado.equipos_que_capitaneo()));
  if not found then
    raise exception 'Solo quienes administran a los dos equipos usan el chat de la scrim'
      using errcode = '42501';
  end if;
  insert into public.conversaciones (tipo, scrim_id) values ('scrim', p_scrim_id)
  on conflict (scrim_id) do nothing;
  select c.id into v_id from public.conversaciones c where c.scrim_id = p_scrim_id;
  return v_id;
end;
$$;

create function privado.enviar_mensaje(p_conversacion_id bigint, p_texto text) returns bigint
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

create function privado.marcar_conversacion_leida(p_conversacion_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := privado.exigir_perfil();
  v_ultimo bigint;
begin
  if p_conversacion_id not in (select privado.mis_conversaciones()) then
    raise exception 'La conversación no existe';
  end if;
  select max(m.id) into v_ultimo from public.mensajes m where m.conversacion_id = p_conversacion_id;
  if v_ultimo is null then
    return;
  end if;
  insert into public.lecturas_conversacion (conversacion_id, perfil_id, leido_hasta_id)
  values (p_conversacion_id, v_yo, v_ultimo)
  on conflict (conversacion_id, perfil_id) do update
    set leido_hasta_id = greatest(public.lecturas_conversacion.leido_hasta_id, excluded.leido_hasta_id);
end;
$$;

-- Conversaciones con mensajes de otros que el usuario no ha leído.
create function privado.contar_conversaciones_sin_leer() returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer
  from privado.mis_conversaciones() c(id)
  where exists (
    select 1 from public.mensajes m
    where m.conversacion_id = c.id
      and m.autor_id <> (select auth.uid())
      and m.id > coalesce((
        select l.leido_hasta_id from public.lecturas_conversacion l
        where l.conversacion_id = c.id and l.perfil_id = (select auth.uid())
      ), 0)
  );
$$;

create function privado.bloquear_jugador(p_nombre_usuario text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := privado.exigir_perfil();
  v_otro uuid := privado.perfil_por_nombre(p_nombre_usuario);
begin
  if v_otro = v_yo then
    raise exception 'No puedes bloquearte a ti mismo';
  end if;
  insert into public.bloqueos (perfil_id, bloqueado_id) values (v_yo, v_otro)
  on conflict do nothing;
end;
$$;

create function privado.desbloquear_jugador(p_nombre_usuario text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := privado.exigir_perfil();
  v_otro uuid := privado.perfil_por_nombre(p_nombre_usuario);
begin
  delete from public.bloqueos b where b.perfil_id = v_yo and b.bloqueado_id = v_otro;
end;
$$;

create function public.abrir_conversacion_directa(p_nombre_usuario text) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.abrir_conversacion_directa(p_nombre_usuario); $$;
create function public.abrir_conversacion_equipo(p_equipo_id bigint) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.abrir_conversacion_equipo(p_equipo_id); $$;
create function public.abrir_conversacion_scrim(p_scrim_id bigint) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.abrir_conversacion_scrim(p_scrim_id); $$;
create function public.enviar_mensaje(p_conversacion_id bigint, p_texto text) returns bigint
language sql security invoker set search_path = ''
as $$ select privado.enviar_mensaje(p_conversacion_id, p_texto); $$;
create function public.marcar_conversacion_leida(p_conversacion_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.marcar_conversacion_leida(p_conversacion_id); $$;
create function public.contar_conversaciones_sin_leer() returns integer
language sql security invoker set search_path = ''
as $$ select privado.contar_conversaciones_sin_leer(); $$;
create function public.bloquear_jugador(p_nombre_usuario text) returns void
language sql security invoker set search_path = ''
as $$ select privado.bloquear_jugador(p_nombre_usuario); $$;
create function public.desbloquear_jugador(p_nombre_usuario text) returns void
language sql security invoker set search_path = ''
as $$ select privado.desbloquear_jugador(p_nombre_usuario); $$;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.conversaciones enable row level security;
alter table public.mensajes enable row level security;
alter table public.lecturas_conversacion enable row level security;
alter table public.bloqueos enable row level security;

create policy conversaciones_leer on public.conversaciones
  for select to authenticated using (id in (select privado.mis_conversaciones()));
create policy mensajes_leer on public.mensajes
  for select to authenticated using (conversacion_id in (select privado.mis_conversaciones()));
create policy lecturas_conversacion_leer on public.lecturas_conversacion
  for select to authenticated using (perfil_id = (select auth.uid()));
create policy bloqueos_leer on public.bloqueos
  for select to authenticated using (perfil_id = (select auth.uid()));

revoke all on public.conversaciones, public.mensajes, public.lecturas_conversacion,
  public.bloqueos from public, anon, authenticated, service_role;
grant select on public.conversaciones, public.mensajes, public.lecturas_conversacion,
  public.bloqueos to authenticated, service_role;

revoke execute on function
  privado.mis_conversaciones(),
  privado.hay_bloqueo(uuid, uuid),
  privado.perfil_por_nombre(text),
  privado.abrir_conversacion_directa(text),
  privado.abrir_conversacion_equipo(bigint),
  privado.abrir_conversacion_scrim(bigint),
  privado.enviar_mensaje(bigint, text),
  privado.marcar_conversacion_leida(bigint),
  privado.contar_conversaciones_sin_leer(),
  privado.bloquear_jugador(text),
  privado.desbloquear_jugador(text),
  public.abrir_conversacion_directa(text),
  public.abrir_conversacion_equipo(bigint),
  public.abrir_conversacion_scrim(bigint),
  public.enviar_mensaje(bigint, text),
  public.marcar_conversacion_leida(bigint),
  public.contar_conversaciones_sin_leer(),
  public.bloquear_jugador(text),
  public.desbloquear_jugador(text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.mis_conversaciones(),
  privado.abrir_conversacion_directa(text),
  privado.abrir_conversacion_equipo(bigint),
  privado.abrir_conversacion_scrim(bigint),
  privado.enviar_mensaje(bigint, text),
  privado.marcar_conversacion_leida(bigint),
  privado.contar_conversaciones_sin_leer(),
  privado.bloquear_jugador(text),
  privado.desbloquear_jugador(text),
  public.abrir_conversacion_directa(text),
  public.abrir_conversacion_equipo(bigint),
  public.abrir_conversacion_scrim(bigint),
  public.enviar_mensaje(bigint, text),
  public.marcar_conversacion_leida(bigint),
  public.contar_conversaciones_sin_leer(),
  public.bloquear_jugador(text),
  public.desbloquear_jugador(text)
to authenticated;
