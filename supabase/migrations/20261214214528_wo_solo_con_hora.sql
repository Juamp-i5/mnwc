-- El W.O. automático solo se da si el partido tenía hora programada (decidido con
-- Carlos el 12 dic 2026). Sin hora, al cerrar el check-in con un solo equipo el
-- partido pasa a revisión de un admin con el motivo 'checkin_sin_hora'.

alter table public.partidos
  drop constraint partidos_revision_ck,
  add constraint partidos_revision_ck check (
    (estado = 'en_revision') = (motivo_revision is not null)
    and motivo_revision in ('reportes_distintos', 'sin_reporte', 'sin_checkin',
      'checkin_sin_hora'));

-- create or replace conserva los permisos de la función original.
create or replace function privado.cerrar_checkins() returns void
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

    if cardinality(v_lados) = 1 and v_partido.programado_en is not null then
      perform privado.confirmar_partido(v_partido.id, v_lados[1], null, null, true, null);
      perform privado.avisar_partido(v_partido.id, 'partido_resuelto');
      insert into privado.auditoria (actor_id, accion, tabla, registro_id, antes, motivo)
      values (null, 'checkin_ausencia', 'partidos', v_partido.id::text, to_jsonb(v_partido),
        'El otro equipo no hizo check-in');
    else
      update public.partidos p set estado = 'en_revision',
        motivo_revision = case when cardinality(v_lados) = 1 then 'checkin_sin_hora'
                               else 'sin_checkin' end
      where p.id = v_partido.id;
      perform privado.avisar_partido(v_partido.id, 'partido_en_revision');
    end if;
  end loop;
end;
$$;
