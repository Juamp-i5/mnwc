-- Ranking y salón de la fama (roadmap, 30 nov 2026).
-- Una vista y no una tabla: todo se calcula de partidos e inscripciones, así
-- que nunca queda desfasado. security_invoker aplica la RLS de quien consulta.
--
-- Supuestos:
-- - Una serie es un partido confirmado; el bye no cuenta y el ganado por
--   ausencia sí.
-- - Cuentan los torneos en curso y finalizados; los cancelados, no.
-- - Los podios (lugar 1 a 3) solo salen de torneos finalizados.
-- - Solo aparecen los equipos con al menos una serie o un podio.

create view public.estadisticas_equipos with (security_invoker = true) as
with series as (
  select i.equipo_id, count(*) as jugadas, count(*) filter (where p.ganador_id = pe.id) as ganadas
  from public.partidos p
  join public.torneos t on t.id = p.torneo_id and t.estado in ('en_curso', 'finalizado')
  join public.participantes_etapa pe
    on pe.etapa_id = p.etapa_id and pe.id in (p.participante_a_id, p.participante_b_id)
  join public.inscripciones i on i.id = pe.inscripcion_id and i.estado = 'confirmada'
  where p.estado = 'confirmado'
  group by i.equipo_id
),
podios as (
  select i.equipo_id,
    count(*) filter (where i.lugar = 1) as campeonatos,
    count(*) filter (where i.lugar = 2) as subcampeonatos,
    count(*) filter (where i.lugar = 3) as terceros
  from public.inscripciones i
  join public.torneos t on t.id = i.torneo_id and t.estado = 'finalizado'
  where i.estado = 'confirmada' and i.lugar <= 3
  group by i.equipo_id
)
select
  e.id as equipo_id,
  e.nombre,
  e.slug,
  e.region,
  e.logo_ruta,
  e.disuelto_en,
  coalesce(s.jugadas, 0) as jugadas,
  coalesce(s.ganadas, 0) as ganadas,
  coalesce(s.jugadas, 0) - coalesce(s.ganadas, 0) as perdidas,
  -- Nulo sin series: 0 % diría que perdió todas.
  round(100.0 * s.ganadas / nullif(s.jugadas, 0), 1) as porcentaje_victorias,
  coalesce(po.campeonatos, 0) as campeonatos,
  coalesce(po.subcampeonatos, 0) as subcampeonatos,
  coalesce(po.terceros, 0) as terceros,
  coalesce(po.campeonatos + po.subcampeonatos + po.terceros, 0) as podios
from public.equipos e
left join series s on s.equipo_id = e.id
left join podios po on po.equipo_id = e.id
where s.equipo_id is not null or po.equipo_id is not null;

-- ---------------------------------------------------------------------------
-- Permisos (D13). Solo lectura.
-- ---------------------------------------------------------------------------

revoke all on public.estadisticas_equipos from public, anon, authenticated, service_role;
grant select on public.estadisticas_equipos to anon, authenticated, service_role;
