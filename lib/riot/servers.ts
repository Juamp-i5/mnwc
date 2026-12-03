/**
 * Plataforma de la API de Riot de cada servidor. Las claves deben coincidir
 * con la tabla servidores, que guarda los nombres que se muestran.
 */
export const RIOT_PLATFORMS = {
  LAN: "la1",
  LAS: "la2",
  NA: "na1",
  BR: "br1",
  EUW: "euw1",
  EUNE: "eun1",
  TR: "tr1",
  ME: "me1",
  KR: "kr",
  JP: "jp1",
  OCE: "oc1",
  SEA: "sg2",
  TW: "tw2",
  VN: "vn2",
  RU: "ru",
} as const;

export type ServerCode = keyof typeof RIOT_PLATFORMS;

export function isServerCode(value: unknown): value is ServerCode {
  return typeof value === "string" && Object.hasOwn(RIOT_PLATFORMS, value);
}

/** Región de Riot de cada servidor: ahí se piden sus partidas (Match-v5). */
export const RIOT_REGIONS: Record<ServerCode, "americas" | "europe" | "asia" | "sea"> = {
  LAN: "americas",
  LAS: "americas",
  NA: "americas",
  BR: "americas",
  EUW: "europe",
  EUNE: "europe",
  TR: "europe",
  ME: "europe",
  RU: "europe",
  KR: "asia",
  JP: "asia",
  OCE: "sea",
  SEA: "sea",
  TW: "sea",
  VN: "sea",
};
