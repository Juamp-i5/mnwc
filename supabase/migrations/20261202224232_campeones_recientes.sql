-- Partidas recientes en el buscador de duo (roadmap; 2 dic 2026).
--
-- Resumen de las últimas partidas de SoloQ, tal como las leyó el servidor de
-- Riot (Match-v5): {"games", "champions": [{"champion", "games", "wins"}],
-- "kda": {"kills", "deaths", "assists"}, "streak"}. Es una copia de lo que
-- dice Riot, no un dato propio: leerlo cuesta una consulta por partida, así
-- que se lee al vincular y al actualizar el rango, no en cada visita. La app
-- valida la forma al leerla. El winrate sale de victorias y derrotas de SoloQ.

alter table public.cuentas_riot
  add column partidas_recientes jsonb not null default '{}',
  add constraint cuentas_riot_partidas_recientes_ck
    check (jsonb_typeof(partidas_recientes) = 'object');

-- Públicas, como el rango; el puuid sigue sin GRANT.
grant select (partidas_recientes) on public.cuentas_riot to anon, authenticated, service_role;

-- La de ladder_soloq, más las partidas recientes. Nulo: Riot no las dio y se
-- quedan las que había.
drop function public.actualizar_rango_riot(bigint, smallint, smallint, integer, integer);
drop function privado.actualizar_rango_riot(bigint, smallint, smallint, integer, integer);

create function privado.actualizar_rango_riot(
  p_cuenta_id bigint, p_rango_id smallint default null, p_puntos smallint default null,
  p_victorias integer default null, p_derrotas integer default null,
  p_partidas jsonb default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.cuentas_riot c
  set rango_id = p_rango_id, puntos_liga = p_puntos, victorias = p_victorias,
      derrotas = p_derrotas, partidas_recientes = coalesce(p_partidas, c.partidas_recientes),
      rango_actualizado_en = now(), actualizado_en = now()
  where c.id = p_cuenta_id and c.perfil_id is not null;
  if not found then
    raise exception 'La cuenta no está vinculada';
  end if;
end;
$$;

create function public.actualizar_rango_riot(
  p_cuenta_id bigint, p_rango_id smallint default null, p_puntos smallint default null,
  p_victorias integer default null, p_derrotas integer default null,
  p_partidas jsonb default null
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.actualizar_rango_riot(
    p_cuenta_id, p_rango_id, p_puntos, p_victorias, p_derrotas, p_partidas);
$$;

revoke execute on function
  privado.actualizar_rango_riot(bigint, smallint, smallint, integer, integer, jsonb),
  public.actualizar_rango_riot(bigint, smallint, smallint, integer, integer, jsonb)
from public, anon, authenticated, service_role;

grant execute on function
  privado.actualizar_rango_riot(bigint, smallint, smallint, integer, integer, jsonb),
  public.actualizar_rango_riot(bigint, smallint, smallint, integer, integer, jsonb)
to service_role;
