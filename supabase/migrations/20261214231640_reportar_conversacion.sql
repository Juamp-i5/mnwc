-- «Reportar conversación» (decidido con Carlos, 12 dic 2026): abre un ticket de
-- Soporte con la conversación adjunta; solo así un admin la lee. La RLS de los
-- mensajes no cambia.
--
-- El ticket guarda hasta qué mensaje se reportó: el admin ve la conversación
-- hasta ese momento, no lo que se escriba después (supuesto). En una directa,
-- el ticket marca al otro jugador como reportado. Cada reporte avisa a todos los
-- admins, así que hay límites: uno abierto por conversación y 10 por hora.

alter table public.tickets_soporte
  add column reporta_hasta_mensaje_id bigint references public.mensajes (id),
  add constraint tickets_soporte_reporta_conversacion_ck
    check (tipo = 'reporte' or reporta_hasta_mensaje_id is null);
create index tickets_soporte_reporta_hasta_mensaje_id_ix
  on public.tickets_soporte (reporta_hasta_mensaje_id);

create function privado.reportar_conversacion(p_conversacion_id bigint, p_texto text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := privado.bloquear_perfil_propio();
  v_conversacion public.conversaciones;
  v_hasta_id bigint;
  v_reportado_id uuid;
  v_ticket_id bigint;
begin
  -- Bloquear el perfil propio (arriba) ordena sus reportes: el límite cuenta bien.
  if (select count(*) from public.tickets_soporte t
      where t.perfil_id = v_yo and t.reporta_hasta_mensaje_id is not null
        and t.creado_en > now() - interval '1 hour') >= 10 then
    raise exception 'Ya hiciste muchos reportes; espera un momento';
  end if;
  select * into v_conversacion from public.conversaciones c
  where c.id = p_conversacion_id and c.id in (select privado.mis_conversaciones());
  if v_conversacion.id is null then
    raise exception 'La conversación no existe';
  end if;
  perform 1 from public.tickets_soporte t
  join public.mensajes h on h.id = t.reporta_hasta_mensaje_id
  where t.perfil_id = v_yo and h.conversacion_id = p_conversacion_id
    and t.estado <> 'cerrado';
  if found then
    raise exception 'Ya reportaste esta conversación; un admin la está revisando';
  end if;
  select max(m.id) into v_hasta_id from public.mensajes m
  where m.conversacion_id = p_conversacion_id;
  if v_hasta_id is null then
    raise exception 'La conversación no tiene mensajes';
  end if;
  -- Como abrir_ticket: una cuenta anonimizada no se señala como reportada.
  if v_conversacion.tipo = 'directa' then
    select p.id into v_reportado_id from public.perfiles p
    where p.id = case when v_conversacion.perfil_a_id = v_yo
        then v_conversacion.perfil_b_id else v_conversacion.perfil_a_id end
      and p.anonimizado_en is null;
  end if;

  insert into public.tickets_soporte
    (perfil_id, tipo, asunto, jugador_reportado_id, reporta_hasta_mensaje_id)
  values (v_yo, 'reporte', 'Reporte de conversación', v_reportado_id, v_hasta_id)
  returning id into v_ticket_id;
  insert into public.mensajes_ticket (ticket_id, autor_id, de_admin, texto)
  values (v_ticket_id, v_yo, false, btrim(p_texto));

  insert into public.notificaciones (perfil_id, tipo, ticket_id)
  select a, 'ticket_nuevo', v_ticket_id from privado.admins() a where a <> v_yo;
  return v_ticket_id;
end;
$$;

-- La conversación adjunta a un reporte: los últimos 200 mensajes hasta el
-- reportado, en orden (como la página de Mensajes). Solo admins.
create function privado.conversacion_reportada(p_ticket_id bigint)
returns table (autor text, texto text, creado_en timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select privado.es_admin()) then
    raise exception 'Solo un admin lee la conversación reportada' using errcode = '42501';
  end if;
  return query
  select r.autor, r.texto, r.creado_en from (
    select p.nombre_usuario as autor, m.texto, m.creado_en, m.id
    from public.tickets_soporte t
    join public.mensajes h on h.id = t.reporta_hasta_mensaje_id
    join public.mensajes m on m.conversacion_id = h.conversacion_id and m.id <= h.id
    join public.perfiles p on p.id = m.autor_id
    where t.id = p_ticket_id
    order by m.id desc
    limit 200
  ) r
  order by r.id;
end;
$$;

create function public.reportar_conversacion(p_conversacion_id bigint, p_texto text)
returns bigint
language sql security invoker set search_path = ''
as $$ select privado.reportar_conversacion(p_conversacion_id, p_texto); $$;

create function public.conversacion_reportada(p_ticket_id bigint)
returns table (autor text, texto text, creado_en timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from privado.conversacion_reportada(p_ticket_id); $$;

revoke execute on function
  privado.reportar_conversacion(bigint, text),
  privado.conversacion_reportada(bigint),
  public.reportar_conversacion(bigint, text),
  public.conversacion_reportada(bigint)
from public, anon, authenticated, service_role;

grant execute on function
  privado.reportar_conversacion(bigint, text),
  privado.conversacion_reportada(bigint),
  public.reportar_conversacion(bigint, text),
  public.conversacion_reportada(bigint)
to authenticated;
