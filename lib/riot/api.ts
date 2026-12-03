import { z } from "zod";
import { type GameStats, soloStats, summarizeGames, type RiotId } from "@/lib/riot/rules";
import { RIOT_PLATFORMS, RIOT_REGIONS, type ServerCode } from "@/lib/riot/servers";

export type RiotFailure = "not_found" | "busy" | "unavailable";
export type RiotResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: RiotFailure };

const accountSchema = z.object({
  puuid: z.string().min(1),
  gameName: z.string().min(1),
  tagLine: z.string().min(1),
});
const iconSchema = z
  .object({ profileIconId: z.number().int() })
  .transform((summoner) => summoner.profileIconId);
const rankSchema = z
  .array(z.looseObject({ queueType: z.string() }))
  .transform(soloStats);

const matchIdsSchema = z.array(z.string().min(1));

const kills = z.number().int().min(0);

/** De una partida, lo que hizo el jugador; null si no está en ella. */
const matchSchema = (puuid: string) =>
  z
    .object({
      info: z.object({
        participants: z.array(
          z.looseObject({
            puuid: z.string(),
            championName: z.string(),
            win: z.boolean(),
            kills,
            deaths: kills,
            assists: kills,
          }),
        ),
      }),
    })
    .transform(({ info }): GameStats | null => {
      const player = info.participants.find((row) => row.puuid === puuid);
      return player
        ? {
            champion: player.championName,
            win: player.win,
            kills: player.kills,
            deaths: player.deaths,
            assists: player.assists,
          }
        : null;
    });

/** Partidas de SoloQ que se leen para los campeones recientes: una consulta cada una. */
export const RECENT_MATCHES = 10;
const SOLO_QUEUE = 420;

const LOCAL_HOSTS = ["127.0.0.1", "localhost"];

/** La clave solo sale hacia Riot o, en pruebas, hacia esta computadora. */
function localOrigin(baseUrl: string) {
  if (!URL.canParse(baseUrl) || !LOCAL_HOSTS.includes(new URL(baseUrl).hostname)) {
    throw new Error("RIOT_API_URL solo puede ser local.");
  }
  return new URL(baseUrl).origin;
}

type RiotApiOptions = {
  apiKey: string;
  /** Solo para pruebas. */
  baseUrl?: string;
  timeoutMs?: number;
};

export function createRiotApi({
  apiKey,
  baseUrl,
  timeoutMs = 5000,
}: RiotApiOptions) {
  const local = baseUrl ? localOrigin(baseUrl) : undefined;
  // Una cuenta se encuentra desde cualquier continente; el ícono y el rango
  // se piden al servidor donde juega.
  const americas = local ?? "https://americas.api.riotgames.com";
  const platform = (server: ServerCode) =>
    local ?? `https://${RIOT_PLATFORMS[server]}.api.riotgames.com`;
  // Las partidas se piden a la región del servidor (Match-v5).
  const region = (server: ServerCode) =>
    local ?? `https://${RIOT_REGIONS[server]}.api.riotgames.com`;

  // name identifica la llamada en el registro: la URL lleva datos del jugador.
  async function get<T>(
    name: string,
    url: string,
    schema: z.ZodType<T>,
  ): Promise<RiotResult<T>> {
    try {
      const response = await fetch(url, {
        headers: { "X-Riot-Token": apiKey },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 404) return { ok: false, reason: "not_found" };
      if (!response.ok) {
        console.error(`Riot ${name}: estado ${response.status}`);
        const reason = response.status === 429 ? "busy" : "unavailable";
        return { ok: false, reason };
      }
      return { ok: true, data: schema.parse(await response.json()) };
    } catch (error) {
      const kind = error instanceof Error ? error.name : "desconocido";
      console.error(`Riot ${name}: ${kind}`);
      return { ok: false, reason: "unavailable" };
    }
  }

  return {
    findAccount({ gameName, tagLine }: RiotId) {
      const path = [gameName, tagLine].map(encodeURIComponent).join("/");
      return get(
        "cuenta",
        `${americas}/riot/account/v1/accounts/by-riot-id/${path}`,
        accountSchema,
      );
    },

    /** Ícono actual; not_found si la cuenta no juega en ese servidor. */
    findIcon(puuid: string, server: ServerCode) {
      return get(
        "ícono",
        `${platform(server)}/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`,
        iconSchema,
      );
    },

    /** Rango de SoloQ con LP, victorias y derrotas; null si no está clasificado. */
    findSoloStats(puuid: string, server: ServerCode) {
      return get(
        "rango",
        `${platform(server)}/lol/league/v4/entries/by-puuid/${encodeURIComponent(puuid)}`,
        rankSchema,
      );
    },

    /**
     * Resumen de sus últimas partidas de SoloQ: campeones, KDA y racha. Una
     * consulta por partida, una tras otra, para no pasar el límite por segundo.
     */
    async findRecentGames(puuid: string, server: ServerCode) {
      const matches = `${region(server)}/lol/match/v5/matches`;
      const ids = await get(
        "partidas",
        `${matches}/by-puuid/${encodeURIComponent(puuid)}/ids?queue=${SOLO_QUEUE}&count=${RECENT_MATCHES}`,
        matchIdsSchema,
      );
      if (!ids.ok) return ids;

      const games: GameStats[] = [];
      for (const id of ids.data) {
        const game = await get("partida", `${matches}/${encodeURIComponent(id)}`, matchSchema(puuid));
        if (!game.ok) return game;
        if (game.data) games.push(game.data);
      }
      return { ok: true as const, data: summarizeGames(games) };
    },
  };
}
