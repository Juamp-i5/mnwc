// Ladder de SoloQ: rangos oficiales de Riot, sin MMR propio.

/** Cada cuánto puede un jugador pedir su rango; la base lo hace cumplir (apartar_actualizacion_rango). */
export const RANK_REFRESH_MINUTES = 10;

/** Porcentaje de victorias, redondeado; null sin partidas. */
export function winRate(wins: number | null, losses: number | null): number | null {
  if (wins === null || losses === null || wins + losses === 0) return null;
  return Math.round((wins / (wins + losses)) * 100);
}

/** (asesinatos + asistencias) / muertes; sin muertes, "Perfecto". */
export function kdaRatio(kda: { kills: number; deaths: number; assists: number }): string {
  if (kda.deaths === 0) return "Perfecto";
  return ((kda.kills + kda.assists) / kda.deaths).toFixed(2);
}

/** La racha, solo si es de dos o más; positiva son victorias. */
export function streakLabel(streak: number): string | null {
  if (Math.abs(streak) < 2) return null;
  return `${Math.abs(streak)} ${streak > 0 ? "victorias" : "derrotas"} seguidas`;
}
