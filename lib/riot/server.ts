import "server-only";
import { cache } from "react";
import { createRiotApi } from "@/lib/riot/api";
import { type ChampionStats, hasRiotKeys, type Rank, type SoloStats } from "@/lib/riot/rules";
import { type ServerCode } from "@/lib/riot/servers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Léelo después de la sesión: así se evalúa en cada petición, no en el build. */
export function isRiotEnabled() {
  return hasRiotKeys(process.env);
}

export function getRiotApi() {
  return createRiotApi({
    apiKey: process.env.RIOT_API_KEY!,
    baseUrl: process.env.RIOT_API_URL,
  });
}

function fail(error: unknown): never {
  throw new Error("No se pudo leer la cuenta de Riot", { cause: error });
}

/** Sus cuentas vinculadas, una por servidor, en orden de servidor. */
export async function getLinkedAccounts(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cuentas_riot")
    .select(
      "id, nombre_juego, etiqueta, region, rango_actualizado_en, puntos_liga, victorias, derrotas, rangos(liga, division)",
    )
    .eq("perfil_id", userId)
    .order("region");
  if (error) fail(error);

  return data.map((row) => ({
    id: row.id,
    riotId: `${row.nombre_juego}#${row.etiqueta}`,
    server: row.region,
    rank: row.rangos
      ? [row.rangos.liga, row.rangos.division].filter(Boolean).join(" ")
      : "Sin clasificar",
    points: row.puntos_liga,
    wins: row.victorias,
    losses: row.derrotas,
    updatedAt: row.rango_actualizado_en,
  }));
}

/** Verificación pendiente, o la última si falló; null si no hay. */
export const getVerification = cache(async (userId: string) => {
  const { data, error } = await createAdminClient()
    .rpc("leer_verificacion_riot", { p_perfil_id: userId })
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;

  return {
    riotId: `${data.nombre_juego}#${data.etiqueta}`,
    iconId: data.icono_id,
    isRetry: data.comprobaciones === 1,
    nextAt: data.siguiente_en,
    waitSeconds: data.espera_s,
    failed: data.fallida,
  };
});

/** Id en la tabla rangos; undefined si no está clasificado. */
export async function getRankId(rank: Rank | null) {
  if (!rank) return undefined;

  const supabase = await createClient();
  const query = supabase.from("rangos").select("id").eq("liga", rank.league);
  const { data, error } = await (
    rank.division === null
      ? query.is("division", null)
      : query.eq("division", rank.division)
  ).single();
  if (error) fail(error);
  return data.id;
}

/**
 * Guarda el rango, los LP, las victorias, las derrotas y, si se leyeron, los
 * campeones recientes. Solo después de verificar la sesión y que la cuenta es
 * suya.
 */
export async function saveSoloStats(
  accountId: number,
  stats: SoloStats | null,
  champions?: ChampionStats[],
) {
  const { error } = await createAdminClient().rpc("actualizar_rango_riot", {
    p_cuenta_id: accountId,
    p_rango_id: await getRankId(stats?.rank ?? null),
    p_puntos: stats?.points ?? undefined,
    p_victorias: stats?.wins ?? undefined,
    p_derrotas: stats?.losses ?? undefined,
    p_campeones: champions,
  });
  if (error) fail(error);
}

/** Los campeones recientes; si Riot falla, ninguno y se quedan los de antes. */
export async function findRecentChampions(puuid: string, server: ServerCode) {
  const champions = await getRiotApi().findRecentChampions(puuid, server);
  return champions.ok ? champions.data : undefined;
}
