-- Moderación (decidido con Carlos, 12 dic 2026): un admin puede quitar la foto
-- de perfil de un jugador (como ya puede con los logos) y ocultar el
-- comentario de una calificación de scrim. Las dos quedan auditadas, con motivo.
--
-- Supuesto: ocultar el comentario lo quita de lo público; el original queda en
-- la auditoría y el puntaje se conserva. El archivo de la foto lo borra el
-- servidor con la ruta que devuelve la función.

alter table public.resenas_scrims
  add column comentario_oculto_en timestamptz,
  add column comentario_oculto_por uuid references public.perfiles (id),
  add constraint resenas_scrims_oculto_ck check (
    (comentario_oculto_en is null) = (comentario_oculto_por is null)
    and (comentario_oculto_en is null or comentario is null)
  );
create index resenas_scrims_comentario_oculto_por_ix
  on public.resenas_scrims (comentario_oculto_por);

-- Devuelve la ruta de la foto quitada, para borrar el archivo.
create function privado.quitar_foto_perfil(p_perfil_id uuid, p_motivo text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_perfil();
  v_ruta text;
begin
  if not privado.es_admin() then
    raise exception 'Solo un admin puede hacer esto' using errcode = '42501';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;

  select p.avatar_ruta into v_ruta from public.perfiles p
  where p.id = p_perfil_id
  for no key update;
  if v_ruta is null then
    raise exception 'El jugador no tiene foto';
  end if;

  update public.perfiles p set avatar_ruta = null where p.id = p_perfil_id;
  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, motivo)
  values (v_admin_id, 'quitar_foto', 'perfiles', p_perfil_id::text,
    jsonb_build_object('avatar_ruta', v_ruta), btrim(p_motivo));
  return v_ruta;
end;
$$;

create function privado.ocultar_comentario_resena(p_resena_id bigint, p_motivo text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin_id uuid := privado.exigir_perfil();
  v_comentario text;
begin
  if not privado.es_admin() then
    raise exception 'Solo un admin puede hacer esto' using errcode = '42501';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'El motivo es obligatorio';
  end if;

  select r.comentario into v_comentario from public.resenas_scrims r
  where r.id = p_resena_id
  for update;
  if v_comentario is null then
    raise exception 'La reseña no tiene comentario';
  end if;

  update public.resenas_scrims r
  set comentario = null, comentario_oculto_en = now(), comentario_oculto_por = v_admin_id
  where r.id = p_resena_id;
  insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, motivo)
  values (v_admin_id, 'ocultar_comentario', 'resenas_scrims', p_resena_id::text,
    jsonb_build_object('comentario', v_comentario), btrim(p_motivo));
end;
$$;

create function public.quitar_foto_perfil(p_perfil_id uuid, p_motivo text) returns text
language sql security invoker set search_path = ''
as $$ select privado.quitar_foto_perfil(p_perfil_id, p_motivo); $$;

create function public.ocultar_comentario_resena(p_resena_id bigint, p_motivo text) returns void
language sql security invoker set search_path = ''
as $$ select privado.ocultar_comentario_resena(p_resena_id, p_motivo); $$;

revoke execute on function
  privado.quitar_foto_perfil(uuid, text),
  privado.ocultar_comentario_resena(bigint, text),
  public.quitar_foto_perfil(uuid, text),
  public.ocultar_comentario_resena(bigint, text)
from public, anon, authenticated, service_role;

grant execute on function
  privado.quitar_foto_perfil(uuid, text),
  privado.ocultar_comentario_resena(bigint, text),
  public.quitar_foto_perfil(uuid, text),
  public.ocultar_comentario_resena(bigint, text)
to authenticated;
