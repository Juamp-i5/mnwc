-- No se le escribe a una cuenta anonimizada (decidido con Carlos, 12 dic 2026).
-- abrir_conversacion_directa ya no la encuentra por nombre; enviar_mensaje
-- también lo rechaza en una conversación directa que ya existía.
-- create or replace conserva los permisos de la función.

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
