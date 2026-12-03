-- Ladder de SoloQ (roadmap: "ladder SoloQ de los jugadores registrados, solo
-- con rangos oficiales de Riot, sin MMR propio"; 2 dic 2026).
--
-- - Cada cuenta guarda, además del rango, sus LP, victorias y derrotas de
--   SoloQ, tal como los da Riot. Los escribe solo el servidor (service_role),
--   al vincular la cuenta o cuando el jugador pide actualizarlos.
-- - La posición se calcula en la vista, por servidor: rango y luego LP.
-- - Supuesto: "en partida" queda pendiente; con la clave personal de Riot,
--   consultarlo por jugador en cada visita agota el límite de la clave.

alter table public.cuentas_riot
  add column puntos_liga smallint,
  add column victorias integer,
  add column derrotas integer,
  add constraint cuentas_riot_puntos_liga_ck check (puntos_liga >= 0),
  add constraint cuentas_riot_partidas_ck check (victorias >= 0 and derrotas >= 0);

-- Públicos como el rango; el puuid sigue sin GRANT.
grant select (puntos_liga, victorias, derrotas) on public.cuentas_riot
  to anon, authenticated, service_role;

-- Lo que el servidor leyó de Riot; un rango nulo es "sin clasificar".
create function privado.actualizar_rango_riot(
  p_cuenta_id bigint, p_rango_id smallint default null, p_puntos smallint default null,
  p_victorias integer default null, p_derrotas integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.cuentas_riot c
  set rango_id = p_rango_id, puntos_liga = p_puntos, victorias = p_victorias,
      derrotas = p_derrotas, rango_actualizado_en = now(), actualizado_en = now()
  where c.id = p_cuenta_id and c.perfil_id is not null;
  if not found then
    raise exception 'La cuenta no está vinculada';
  end if;
end;
$$;

create function public.actualizar_rango_riot(
  p_cuenta_id bigint, p_rango_id smallint default null, p_puntos smallint default null,
  p_victorias integer default null, p_derrotas integer default null
) returns void
language sql security invoker set search_path = ''
as $$
  select privado.actualizar_rango_riot(p_cuenta_id, p_rango_id, p_puntos, p_victorias, p_derrotas);
$$;

-- Las cuentas clasificadas de los perfiles activos, con su posición por
-- servidor. security_invoker: aplica la RLS de quien la lee.
create view public.ladder_soloq with (security_invoker = true) as
select
  c.id as cuenta_id, c.region, c.nombre_juego, c.etiqueta,
  c.rango_id, r.liga, r.division, c.puntos_liga, c.victorias, c.derrotas,
  c.rango_actualizado_en,
  p.nombre_usuario, p.avatar_ruta, p.nacionalidad,
  rank() over (
    partition by c.region order by c.rango_id desc, c.puntos_liga desc nulls last
  ) as posicion
from public.cuentas_riot c
join public.perfiles p on p.id = c.perfil_id
join public.rangos r on r.id = c.rango_id
where p.anonimizado_en is null;

-- ---------------------------------------------------------------------------
-- Permisos (D13)
-- ---------------------------------------------------------------------------

revoke all on public.ladder_soloq from public, anon, authenticated, service_role;
grant select on public.ladder_soloq to anon, authenticated, service_role;

revoke execute on function
  privado.actualizar_rango_riot(bigint, smallint, smallint, integer, integer),
  public.actualizar_rango_riot(bigint, smallint, smallint, integer, integer)
from public, anon, authenticated, service_role;

grant execute on function
  privado.actualizar_rango_riot(bigint, smallint, smallint, integer, integer),
  public.actualizar_rango_riot(bigint, smallint, smallint, integer, integer)
to service_role;
