-- Check-in de partidos (decidido con Carlos, 30 nov 2026): cada equipo hace
-- check-in para cada partido; quien no lo hace, pierde.
--
-- - El check-in abre 30 minutos antes del partido y cierra 15 minutos después
--   de su hora: los 15 minutos para empezar que ya existían. La hora del
--   partido es la programada o, si no tiene, cuando quedó listo (nunca antes
--   del inicio del torneo).
-- - Lo hace el propietario, un manager o el capitán, como reportar.
-- - Reportar también cuenta como check-in: quien reporta se presentó.
-- - Al cerrar, una tarea de cada minuto: si solo un equipo hizo check-in,
--   gana por ausencia; si ninguno, el partido pasa a revisión de un admin
--   (supuesto: no hay a quién darle la victoria).

create table public.checkins_partido (
  partido_id bigint not null references public.partidos (id),
  participante_id bigint not null references public.participantes_etapa (id),
  perfil_id uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  constraint checkins_partido_pk primary key (partido_id, participante_id)
);
create index checkins_partido_participante_ix on public.checkins_partido (participante_id);
create index checkins_partido_perfil_ix on public.checkins_partido (perfil_id);

alter table public.partidos
  drop constraint partidos_revision_ck,
  add constraint partidos_revision_ck check (
    (estado = 'en_revision') = (motivo_revision is not null)
    and motivo_revision in ('reportes_distintos', 'sin_reporte', 'sin_checkin'));

-- ---------------------------------------------------------------------------
-- Ventana del check-in: el único lugar donde vive (como reportar_antes_de).
-- ---------------------------------------------------------------------------

create function public.hora_del_partido(p public.partidos) returns timestamptz
language sql stable security invoker set search_path = '' as $$
  select case when p.listo_en is not null then
    greatest(p.listo_en, coalesce(p.programado_en, t.inicio_en))
  end
  from public.torneos t where t.id = p.torneo_id;
$$;

create function public.checkin_abre_en(p public.partidos) returns timestamptz
language sql stable security invoker set search_path = '' as $$
  select public.hora_del_partido(p) - interval '30 minutes';
$$;

create function public.checkin_cierra_en(p public.partidos) returns timestamptz
language sql stable security invoker set search_path = '' as $$
  select public.hora_del_partido(p) + interval '15 minutes';
$$;

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

create function privado.hacer_checkin(p_partido_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.exigir_perfil();
  v_partido public.partidos := privado.bloquear_partido(p_partido_id);
  v_lado bigint := privado.lado_del_capitan(v_partido);
begin
  if v_partido.estado <> 'listo' then
    raise exception 'El partido no espera check-in';
  end if;
  if now() < public.checkin_abre_en(v_partido) then
    raise exception 'El check-in abre 30 minutos antes del partido';
  end if;
  if now() > public.checkin_cierra_en(v_partido) then
    raise exception 'El check-in ya cerró';
  end if;

  insert into public.checkins_partido (partido_id, participante_id, perfil_id)
  values (p_partido_id, v_lado, v_perfil_id)
  on conflict (partido_id, participante_id) do nothing;
end;
$$;

create function public.hacer_checkin(p_partido_id bigint) returns void
language sql security invoker set search_path = ''
as $$ select privado.hacer_checkin(p_partido_id); $$;

-- Quien reporta se presentó.
create function privado.checkin_al_reportar() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.checkins_partido (partido_id, participante_id, perfil_id)
  values (new.partido_id, new.participante_id, new.reportado_por)
  on conflict (partido_id, participante_id) do nothing;
  return new;
end;
$$;

create trigger reportes_partido_checkin after insert on public.reportes_partido
  for each row execute function privado.checkin_al_reportar();

-- Cada minuto. SKIP LOCKED: si alguien lo está tocando, se revisa después.
create function privado.cerrar_checkins() returns void
language plpgsql set search_path = '' as $$
declare
  v_partido public.partidos;
  v_lados bigint[];
begin
  for v_partido in
    select p.* from public.partidos p
    join public.torneos t on t.id = p.torneo_id
    where p.estado = 'listo' and t.estado = 'en_curso'
      and public.checkin_cierra_en(p) <= now()
      and (select count(*) from public.checkins_partido c where c.partido_id = p.id) < 2
    order by p.id
    for update of p skip locked
  loop
    select array_agg(c.participante_id) into v_lados
    from public.checkins_partido c where c.partido_id = v_partido.id;

    if cardinality(v_lados) = 1 then
      perform privado.confirmar_partido(v_partido.id, v_lados[1], null, null, true, null);
      perform privado.avisar_partido(v_partido.id, 'partido_resuelto');
      insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, motivo)
      values (null, 'checkin_ausencia', 'partidos', v_partido.id::text, to_jsonb(v_partido),
        'El otro equipo no hizo check-in');
    else
      update public.partidos p set estado = 'en_revision', motivo_revision = 'sin_checkin'
      where p.id = v_partido.id;
      perform privado.avisar_partido(v_partido.id, 'partido_en_revision');
    end if;
  end loop;
end;
$$;

select cron.schedule('cerrar_checkins', '* * * * *', 'select privado.cerrar_checkins()');

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.checkins_partido enable row level security;
-- La subconsulta aplica la RLS de partidos (y la de torneos).
create policy checkins_partido_leer on public.checkins_partido
  for select to anon, authenticated
  using (exists (select 1 from public.partidos p where p.id = partido_id));
revoke all on public.checkins_partido from public, anon, authenticated, service_role;
grant select on public.checkins_partido to anon, authenticated, service_role;

revoke execute on function
  privado.hacer_checkin(bigint),
  privado.checkin_al_reportar(),
  privado.cerrar_checkins(),
  public.hacer_checkin(bigint),
  public.hora_del_partido(public.partidos),
  public.checkin_abre_en(public.partidos),
  public.checkin_cierra_en(public.partidos)
from public, anon, authenticated, service_role;

grant execute on function
  privado.hacer_checkin(bigint),
  public.hacer_checkin(bigint)
to authenticated;
-- Columnas calculadas que la API ofrece al leer partidos. Como el plazo para
-- reportar, solo las ven quienes tienen sesión.
grant execute on function
  public.hora_del_partido(public.partidos),
  public.checkin_abre_en(public.partidos),
  public.checkin_cierra_en(public.partidos)
to authenticated, service_role;
