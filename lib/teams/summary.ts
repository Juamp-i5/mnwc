import "server-only";
import { createClient } from "@/lib/supabase/server";
import { averageRankId, playerRankId } from "@/lib/teams/rank";
import { rankName } from "@/lib/tournaments/format";

export type TeamSummary = {
  /** Promedio de 0 a 10; null sin calificaciones. */
  rating: number | null;
  reviews: number;
  /** Rango promedio de los titulares, o null si ninguno tiene. */
  averageRank: { id: number; name: string } | null;
};

function fail(error: unknown): never {
  throw new Error("No se pudo leer el resumen de los equipos", { cause: error });
}

/**
 * Calificación y rango promedio de cada equipo. server: el de la scrim, para
 * usar la cuenta de cada titular en ese servidor.
 */
export async function getTeamSummaries(
  teams: { id: number; server?: string | null }[],
): Promise<Map<number, TeamSummary>> {
  const ids = [...new Set(teams.map(({ id }) => id))];
  if (ids.length === 0) return new Map();
  const supabase = await createClient();

  const [ratings, starters, ranks] = await Promise.all([
    supabase
      .from("calificaciones_equipos")
      .select("equipo_id, promedio, resenas")
      .in("equipo_id", ids),
    supabase
      .from("jugadores_equipos")
      .select("equipo_id, perfil_id")
      .in("equipo_id", ids)
      .eq("tipo", "titular")
      .is("salida_en", null),
    supabase.from("rangos").select("id, liga, division"),
  ]);
  if (ratings.error) fail(ratings.error);
  if (starters.error) fail(starters.error);
  if (ranks.error) fail(ranks.error);

  const players = [...new Set(starters.data.map(({ perfil_id }) => perfil_id))];
  const accounts =
    players.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("cuentas_riot")
          .select("perfil_id, region, rango_id")
          .in("perfil_id", players);
  if (accounts.error) fail(accounts.error);

  const names = new Map(ranks.data.map((rank) => [rank.id, rankName(rank)]));
  return new Map(
    teams.map(({ id, server }) => {
      const rating = ratings.data.find(({ equipo_id }) => equipo_id === id);
      const rankIds = starters.data
        .filter(({ equipo_id }) => equipo_id === id)
        .map(({ perfil_id }) =>
          playerRankId(
            accounts.data
              .filter((account) => account.perfil_id === perfil_id)
              .map(({ region, rango_id }) => ({ server: region, rankId: rango_id })),
            server,
          ),
        );
      const average = averageRankId(rankIds);
      return [
        id,
        {
          rating: rating?.promedio ?? null,
          reviews: rating?.resenas ?? 0,
          averageRank: average ? { id: average, name: names.get(average) ?? "" } : null,
        },
      ];
    }),
  );
}
