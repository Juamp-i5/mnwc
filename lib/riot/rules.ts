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
