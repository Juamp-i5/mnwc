-- Perfil completo (decidido con Carlos, 30 nov 2026): foto, nacionalidad,
-- servidor principal e idiomas, públicos; fecha de nacimiento y celular,
-- opcionales y privados.
--
-- Supuestos:
-- - Fecha de nacimiento y celular solo los ve el dueño: no hay edad mínima,
--   así que pueden ser datos de menores. Van en una tabla aparte con RLS
--   propia, sin acceso anónimo.
-- - Nacionalidad: código ISO de dos letras (la app tiene la lista).
-- - Celular con lada internacional (E.164).

alter table public.perfiles
  add column avatar_ruta text,
  add column nacionalidad text,
  add column servidor_principal text references public.servidores (codigo),
  -- Ruta <id del perfil>/<uuid>.<ext>: nunca una URL ni la carpeta de otro.
  add constraint perfiles_avatar_ruta_ck check (
    avatar_ruta ~ ('^' || id::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$')
  ),
  add constraint perfiles_nacionalidad_ck check (nacionalidad ~ '^[A-Z]{2}$');
create index perfiles_servidor_principal_ix on public.perfiles (servidor_principal);

create table public.perfiles_idiomas (
  perfil_id uuid not null references public.perfiles (id),
  idioma text not null,
  constraint perfiles_idiomas_pk primary key (perfil_id, idioma),
  constraint perfiles_idiomas_idioma_ck check (idioma in (
    'es', 'en', 'pt', 'fr', 'de', 'it', 'ru', 'tr', 'ar', 'ko', 'ja', 'zh', 'vi', 'pl', 'tl'
  ))
);

create table public.perfiles_privados (
  perfil_id uuid primary key references public.perfiles (id),
  fecha_nacimiento date,
  celular text,
  actualizado_en timestamptz not null default now(),
  constraint perfiles_privados_fecha_nacimiento_ck check (fecha_nacimiento >= '1900-01-01'),
  constraint perfiles_privados_celular_ck check (celular ~ '^\+[1-9][0-9]{7,14}$')
);

-- ---------------------------------------------------------------------------
-- Storage: fotos de perfil
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', true, 1048576, array['image/png', 'image/jpeg', 'image/webp']);

-- Como logos: público por URL; cada quien sube, ve y borra solo en su carpeta.
create policy avatares_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatares'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy avatares_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatares_borrar on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

-- Bloquea el perfil propio, si sigue activo, y devuelve su id.
create function privado.bloquear_perfil_propio() returns uuid
language plpgsql set search_path = '' as $$
declare
  v_perfil_id uuid := (select auth.uid());
begin
  perform 1 from public.perfiles p
  where p.id = v_perfil_id and p.anonimizado_en is null
  for no key update;
  if not found then
    raise exception 'El perfil no existe o ya está anonimizado';
  end if;
  return v_perfil_id;
end;
$$;

-- Reemplaza todo: un dato nulo o vacío se quita.
create function privado.actualizar_datos_perfil(
  p_nacionalidad text default null, p_servidor text default null,
  p_idiomas text[] default '{}', p_fecha_nacimiento date default null,
  p_celular text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
begin
  if p_fecha_nacimiento > current_date then
    raise exception 'La fecha de nacimiento no puede ser futura';
  end if;

  update public.perfiles p
  set nacionalidad = nullif(p_nacionalidad, ''), servidor_principal = nullif(p_servidor, '')
  where p.id = v_perfil_id;

  delete from public.perfiles_idiomas i where i.perfil_id = v_perfil_id;
  insert into public.perfiles_idiomas (perfil_id, idioma)
  select distinct v_perfil_id, x from unnest(coalesce(p_idiomas, '{}')) x;

  if p_fecha_nacimiento is null and nullif(p_celular, '') is null then
    delete from public.perfiles_privados pr where pr.perfil_id = v_perfil_id;
  else
    insert into public.perfiles_privados as pr (perfil_id, fecha_nacimiento, celular)
    values (v_perfil_id, p_fecha_nacimiento, nullif(p_celular, ''))
    on conflict (perfil_id) do update set
      fecha_nacimiento = excluded.fecha_nacimiento,
      celular = excluded.celular,
      actualizado_en = now();
  end if;
end;
$$;

-- p_ruta nula quita la foto. El CHECK de la tabla valida la carpeta.
create function privado.actualizar_avatar(p_ruta text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
begin
  if p_ruta is not null then
    perform 1 from storage.objects o where o.bucket_id = 'avatares' and o.name = p_ruta;
    if not found then
      raise exception 'La foto no existe';
    end if;
  end if;
  update public.perfiles p set avatar_ruta = p_ruta where p.id = v_perfil_id;
end;
$$;

create function public.actualizar_datos_perfil(
  p_nacionalidad text default null, p_servidor text default null,
  p_idiomas text[] default '{}', p_fecha_nacimiento date default null,
  p_celular text default null
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.actualizar_datos_perfil(
    p_nacionalidad, p_servidor, p_idiomas, p_fecha_nacimiento, p_celular);
$$;

create function public.actualizar_avatar(p_ruta text default null) returns void
language sql security invoker set search_path = ''
as $$ select privado.actualizar_avatar(p_ruta); $$;

-- La de roles_equipos, más la foto, los idiomas y los datos privados.
create or replace function privado.anonimizar_perfil(p_perfil_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_equipo_id bigint;
begin
  -- Bloquea el perfil primero: nadie puede unirlo a un equipo mientras tanto.
  perform 1 from public.perfiles p
  where p.id = p_perfil_id and p.anonimizado_en is null
  for no key update;
  if not found then
    raise exception 'El perfil no existe o ya está anonimizado';
  end if;

  for v_equipo_id in
    select j.equipo_id from public.jugadores_equipos j
    where j.perfil_id = p_perfil_id and j.salida_en is null
    order by j.equipo_id
  loop
    perform privado.bloquear_equipo(v_equipo_id);
    perform 1 from public.jugadores_equipos j
    where j.equipo_id = v_equipo_id and j.perfil_id = p_perfil_id
      and j.cargo = 'propietario' and j.salida_en is null;
    if found then
      raise exception 'Pasa la propiedad o disuelve tus equipos antes';
    end if;
    update public.jugadores_equipos j
    set salida_en = clock_timestamp(), salida_por = p_perfil_id
    where j.equipo_id = v_equipo_id and j.perfil_id = p_perfil_id
      and j.salida_en is null;
  end loop;

  update public.invitaciones_equipos i
  set estado = 'cancelada', respondida_en = now()
  where i.perfil_id = p_perfil_id and i.estado = 'pendiente';

  update public.perfiles p
  set nombre_usuario = 'eliminado_' || substr(md5(gen_random_uuid()::text), 1, 12),
      anonimizado_en = now()
  where p.id = p_perfil_id;

  -- Las redes, la foto y los datos personales identifican a la persona; no son
  -- historial. El archivo de la foto lo borra el servidor antes.
  delete from public.redes_perfiles r where r.perfil_id = p_perfil_id;
  update public.perfiles p
  set avatar_ruta = null, nacionalidad = null, servidor_principal = null
  where p.id = p_perfil_id;
  delete from public.perfiles_idiomas i where i.perfil_id = p_perfil_id;
  delete from public.perfiles_privados pr where pr.perfil_id = p_perfil_id;

  perform privado.soltar_cuenta_riot(p_perfil_id, null);

  update privado.roles_plataforma r
  set revocado_en = now()
  where r.perfil_id = p_perfil_id and r.revocado_en is null;

  -- Al final: soltar la cuenta espera a quien esté cerrando la verificación.
  delete from public.notificaciones n where n.perfil_id = p_perfil_id;
end;
$$;


-- ---------------------------------------------------------------------------
-- Seguridad (D13). Primero se quita todo; luego se concede lo mínimo.
-- ---------------------------------------------------------------------------

alter table public.perfiles_idiomas enable row level security;
alter table public.perfiles_privados enable row level security;

create policy perfiles_idiomas_leer on public.perfiles_idiomas
  for select to anon, authenticated using (true);
create policy perfiles_privados_leer_propios on public.perfiles_privados
  for select to authenticated using (perfil_id = (select auth.uid()));

revoke all on public.perfiles_idiomas, public.perfiles_privados
  from public, anon, authenticated, service_role;
grant select on public.perfiles_idiomas to anon, authenticated, service_role;
grant select on public.perfiles_privados to authenticated, service_role;

revoke execute on function
  privado.bloquear_perfil_propio(),
  privado.actualizar_datos_perfil(text, text, text[], date, text),
  privado.actualizar_avatar(text),
  public.actualizar_datos_perfil(text, text, text[], date, text),
  public.actualizar_avatar(text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.actualizar_datos_perfil(text, text, text[], date, text),
  privado.actualizar_avatar(text),
  public.actualizar_datos_perfil(text, text, text[], date, text),
  public.actualizar_avatar(text)
to authenticated;
