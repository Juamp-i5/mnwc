// Sin dependencias del servidor: la barra de partidos del encabezado.
import type { MatchState } from "@/lib/tournaments/match";

export type StripCandidate = {
  id: number;
  state: MatchState;
  scheduledAt: string | null;
  /** listo_en: cuándo el partido tuvo a sus dos rivales. */
  readyAt: string | null;
  tournamentStartsAt: string;
};

/** Cuánto tiempo después de su hora sigue «En juego» un partido listo. */
export const LIVE_WINDOW_MS = 3 * 60 * 60 * 1000;

/** Hora más antigua que puede tener un partido para salir en la barra. */
export function stripWindowStart(now: Date): Date {
  return new Date(now.getTime() - LIVE_WINDOW_MS);
}

/**
 * Hora del partido en milisegundos, o null si no tiene. Un listo usa la misma
 * regla que public.hora_del_partido (el check-in):
 * greatest(listo_en, coalesce(programado_en, inicio del torneo)). La barra no
 * puede pedirla a la base porque también la ven visitantes sin sesión. Un
 * pendiente solo tiene la hora que le programó un admin.
 */
function matchTime(match: StripCandidate): number | null {
  const ms = (iso: string) => new Date(iso).getTime();
  if (match.state === "listo" && match.readyAt) {
    return Math.max(ms(match.readyAt), ms(match.scheduledAt ?? match.tournamentStartsAt));
  }
  return match.scheduledAt ? ms(match.scheduledAt) : null;
}

/**
 * Partidos de la barra: primero los que están en juego (listos y con su hora
 * pasada hace menos de LIVE_WINDOW_MS) y luego los próximos, por hora.
 * `time` es la hora que se muestra. Un partido repetido (la consulta junta
 * dos resultados) sale una vez.
 */
export function stripMatches<T extends StripCandidate>(
  matches: T[],
  now: Date,
  limit = 8,
): (T & { live: boolean; time: string })[] {
  const nowMs = now.getTime();
  const start = stripWindowStart(now).getTime();

  const unique = [...new Map(matches.map((match) => [match.id, match])).values()];
  return unique
    .flatMap((match) => {
      const time = matchTime(match);
      if (time === null) return [];
      const live = match.state === "listo" && time <= nowMs && time >= start;
      const upcoming =
        (match.state === "listo" || match.state === "pendiente") && time > nowMs;
      if (!live && !upcoming) return [];
      return [{ ...match, live, ms: time }];
    })
    .sort((a, b) => Number(b.live) - Number(a.live) || a.ms - b.ms)
    .slice(0, limit)
    .map(({ ms, ...match }) => ({ ...match, time: new Date(ms).toISOString() }) as T & {
      live: boolean;
      time: string;
    });
}
