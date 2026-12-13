// Sin dependencias del servidor: la barra de partidos del encabezado.
import type { MatchState } from "@/lib/tournaments/match";

export type StripCandidate = {
  id: number;
  state: MatchState;
  scheduledAt: string | null;
};

/** Cuánto tiempo después de su hora sigue «En juego» un partido listo. */
export const LIVE_WINDOW_MS = 3 * 60 * 60 * 1000;

/** Hora más antigua que puede tener un partido para salir en la barra. */
export function stripWindowStart(now: Date): Date {
  return new Date(now.getTime() - LIVE_WINDOW_MS);
}

/**
 * Partidos de la barra: primero los que están en juego (listos y con su hora
 * pasada hace menos de LIVE_WINDOW_MS) y luego los próximos, por hora. Los
 * partidos sin hora no salen.
 */
export function stripMatches<T extends StripCandidate>(
  matches: T[],
  now: Date,
  limit = 8,
): (T & { live: boolean; scheduledAt: string })[] {
  const start = stripWindowStart(now).getTime();
  const time = (match: { scheduledAt: string }) =>
    new Date(match.scheduledAt).getTime();

  return matches
    .filter((match): match is T & { scheduledAt: string } => !!match.scheduledAt)
    .map((match) => ({
      ...match,
      live:
        match.state === "listo" &&
        time(match) <= now.getTime() &&
        time(match) >= start,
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
