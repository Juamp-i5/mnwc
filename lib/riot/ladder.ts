// Ladder de SoloQ: rangos oficiales de Riot, sin MMR propio.
import { RECENT_MATCHES } from "@/lib/riot/api";

/** Cada cuánto puede un jugador pedir su rango: cuida el límite de la clave de Riot. */
export const RANK_REFRESH_MINUTES = 10;

export function canRefreshRank(updatedAt: string | null, now: Date): boolean {
  if (!updatedAt) return true;
  return now.getTime() - new Date(updatedAt).getTime() >= RANK_REFRESH_MINUTES * 60_000;
}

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

/**
 * La racha, solo si es de dos o más; positiva son victorias. Si abarca todas
 * las partidas leídas y se leyó el tope, pudo ser más larga: se muestra como
 * mínimo. Con menos partidas que el tope no hay más historial y es exacta.
 */
export function streakLabel(streak: number, games?: number): string | null {
  const length = Math.abs(streak);
  if (length < 2) return null;
  const atLeast = games !== undefined && length === games && games >= RECENT_MATCHES ? "+" : "";
  return `${length}${atLeast} ${streak > 0 ? "victorias" : "derrotas"} seguidas`;
}
