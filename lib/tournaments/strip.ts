// Sin dependencias del servidor: la barra de partidos del encabezado.
import type { MatchState } from "@/lib/tournaments/match";

export type StripCandidate = {
  id: number;
  state: MatchState;
  scheduledAt: string | null;
};

/**
 * Partidos de la barra: primero los que están en juego (listos y con su hora
 * ya pasada, o sin hora) y luego los próximos, por hora.
 */
export function stripMatches<T extends StripCandidate>(
  matches: T[],
  now: Date,
  limit = 8,
): (T & { live: boolean })[] {
  const time = (match: T) =>
    match.scheduledAt ? new Date(match.scheduledAt).getTime() : -Infinity;

  return matches
    .map((match) => ({
      ...match,
      live: match.state === "listo" && time(match) <= now.getTime(),
    }))
    .filter(
      (match) =>
        match.live ||
        ((match.state === "listo" || match.state === "pendiente") &&
          time(match) > now.getTime()),
    )
    .sort((a, b) => Number(b.live) - Number(a.live) || time(a) - time(b))
    .slice(0, limit);
}
