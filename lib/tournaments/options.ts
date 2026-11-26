// Aparte de schemas.ts para que el navegador no cargue Zod.

export const FORMATS = {
  eliminacion_directa: "Eliminación directa",
  doble_eliminacion: "Doble eliminación",
  suizo: "Suizo",
  round_robin: "Round robin",
  grupos: "Grupos",
  play_ins: "Play-ins",
} as const;

export const SCHEDULES = { fijo: "Fijo", flexible: "Flexible" } as const;
export const POOL_TYPES = { fija: "Fija", variable: "Variable" } as const;

export type Format = keyof typeof FORMATS;

export type Schedule = keyof typeof SCHEDULES;
export type PoolType = keyof typeof POOL_TYPES;

// Igual que torneos_equipos_ck y torneos_bolsa_ck: reglas de Riot.
export const MIN_TEAMS = 4;
export const MIN_POOL_SHARE = 7000;
export const FULL_SHARE = 10000;

export const MAX_TEAMS = 1024;

// Igual que torneos_grupos_ck.
export const MIN_GROUP_SIZE = 3;
export const MAX_GROUP_SIZE = 16;

export const BEST_OF = { 1: "Al mejor de 1", 3: "Al mejor de 3", 5: "Al mejor de 5" } as const;
