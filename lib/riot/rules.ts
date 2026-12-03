import { z } from "zod";

const RIOT_ID_MESSAGE = "Escribe tu Riot ID completo, por ejemplo Nombre#LAN.";

export type RiotId = { gameName: string; tagLine: string };

// Mismos largos que cuentas_riot; con u se cuentan caracteres, como Postgres.
const RIOT_ID_PATTERN = /^([^#\p{Cc}]{1,16})#([^#\p{Cc}]{1,5})$/u;

export const riotIdSchema = z
  .string({ error: RIOT_ID_MESSAGE })
  .transform((value, context): RiotId => {
    // El cliente de Riot agrega marcas invisibles al copiar.
    const clean = value
      .replace(/\p{Cf}/gu, "")
      .trim()
      .replace(/ *# */g, "#");
    const match = RIOT_ID_PATTERN.exec(clean);
    if (!match) {
      context.addIssue({ code: "custom", message: RIOT_ID_MESSAGE });
      return z.NEVER;
    }
    return { gameName: match[1], tagLine: match[2] };
  });

// Nombres de Riot y los de la tabla rangos.
const LEAGUES = {
  IRON: "Hierro",
  BRONZE: "Bronce",
  SILVER: "Plata",
  GOLD: "Oro",
  PLATINUM: "Platino",
  EMERALD: "Esmeralda",
  DIAMOND: "Diamante",
};
// Riot les pone división I, pero en rangos no tienen.
const TOP_LEAGUES = {
  MASTER: "Maestro",
  GRANDMASTER: "Gran Maestro",
  CHALLENGER: "Challenger",
};

export type Rank = { league: string; division: string | null };

const soloEntrySchema = z.union([
  z.object({
    tier: z.enum(Object.keys(LEAGUES) as (keyof typeof LEAGUES)[]),
    rank: z.enum(["IV", "III", "II", "I"]),
  }),
  z.object({
    tier: z.enum(Object.keys(TOP_LEAGUES) as (keyof typeof TOP_LEAGUES)[]),
    rank: z.unknown(),
  }),
]);

/**
 * Rango de SoloQ; null si no está clasificado. Una liga desconocida lanza un
 * error para no confundirla con sin clasificar.
 */
export function soloRank(entries: { queueType: string }[]): Rank | null {
  const entry = entries.find((row) => row.queueType === "RANKED_SOLO_5x5");
  if (!entry) return null;

  const { tier, rank } = soloEntrySchema.parse(entry);
  return tier in LEAGUES
    ? {
        league: LEAGUES[tier as keyof typeof LEAGUES],
        division: rank as string,
      }
    : {
        league: TOP_LEAGUES[tier as keyof typeof TOP_LEAGUES],
        division: null,
      };
}

export function formatWait(seconds: number) {
  const rest = String(seconds % 60).padStart(2, "0");
  return `${Math.floor(seconds / 60)}:${rest}`;
}

/** Sin las dos llaves no se puede verificar una cuenta. */
export function hasRiotKeys(env: Record<string, string | undefined>): boolean {
  return Boolean(env.RIOT_API_KEY?.trim() && env.SUPABASE_SECRET_KEY?.trim());
}

export type SoloStats = {
  rank: Rank;
  points: number | null;
  wins: number | null;
  losses: number | null;
};

// Riot siempre los manda; si faltan, quedan vacíos en vez de romper el rango.
const count = z.number().int().min(0).nullable().catch(null);
const soloNumbersSchema = z.object({
  leaguePoints: count.optional(),
  wins: count.optional(),
  losses: count.optional(),
});

/** El rango de SoloQ con sus LP, victorias y derrotas; null si no está clasificado. */
export function soloStats(entries: { queueType: string }[]): SoloStats | null {
  const rank = soloRank(entries);
  if (!rank) return null;
  const entry = entries.find((row) => row.queueType === "RANKED_SOLO_5x5");
  const { leaguePoints, wins, losses } = soloNumbersSchema.parse(entry);
  return { rank, points: leaguePoints ?? null, wins: wins ?? null, losses: losses ?? null };
}

export type ChampionStats = { champion: string; games: number; wins: number };

/**
 * Los campeones más jugados en esas partidas (de la más reciente a la más
 * vieja), con partidas y victorias. En empate, el que jugó más recientemente.
 */
export function recentChampions(
  games: { champion: string; win: boolean }[],
  max = 3,
): ChampionStats[] {
  const byChampion = new Map<string, ChampionStats>();
  for (const { champion, win } of games) {
    const stats = byChampion.get(champion) ?? { champion, games: 0, wins: 0 };
    stats.games += 1;
    if (win) stats.wins += 1;
    byChampion.set(champion, stats);
  }
  // sort es estable: en empate queda el orden de aparición.
  return [...byChampion.values()].sort((a, b) => b.games - a.games).slice(0, max);
}

export type GameStats = {
  champion: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
};

export type RecentGames = {
  games: number;
  champions: ChampionStats[];
  kda: { kills: number; deaths: number; assists: number } | null;
  /** Victorias seguidas (positiva) o derrotas seguidas (negativa). */
  streak: number;
};

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/**
 * Resumen de sus últimas partidas (de la más reciente a la más vieja): los
 * campeones más jugados, el KDA promedio y la racha actual.
 */
export function summarizeGames(games: GameStats[]): RecentGames {
  if (games.length === 0) return { games: 0, champions: [], kda: null, streak: 0 };
  const average = (key: "kills" | "deaths" | "assists") =>
    oneDecimal(games.reduce((sum, game) => sum + game[key], 0) / games.length);
  const run = games.findIndex(({ win }) => win !== games[0].win);
  const length = run === -1 ? games.length : run;
  return {
    games: games.length,
    champions: recentChampions(games),
    kda: { kills: average("kills"), deaths: average("deaths"), assists: average("assists") },
    streak: games[0].win ? length : -length,
  };
}

const atLeast = (min: number) => z.number().int().min(min);
const recentGamesSchema = z.object({
  games: atLeast(0),
  champions: z.array(
    z.object({ champion: z.string().min(1), games: atLeast(1), wins: atLeast(0) }),
  ),
  kda: z
    .object({ kills: z.number().min(0), deaths: z.number().min(0), assists: z.number().min(0) })
    .nullable(),
  streak: z.number().int(),
});

/** El resumen guardado en la cuenta; algo inválido queda como sin partidas. */
export function parseRecentGames(value: unknown): RecentGames {
  const parsed = recentGamesSchema.safeParse(value);
  return parsed.success ? parsed.data : { games: 0, champions: [], kda: null, streak: 0 };
}
