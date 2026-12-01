import { firstParam } from "@/lib/search-params";
import { isTimeZone, toLocalDateTime } from "@/lib/tournaments/dates";

// Los ids de rangos van de 1 (Hierro IV) a 31 (Challenger).
const MAX_RANK_ID = 31;

export type ScrimFilters = {
  minRankId: number | null;
  maxRankId: number | null;
  /** AAAA-MM-DD, en la zona de quien busca. */
  day: string | null;
  timeZone: string | null;
};

function rankId(value: string | undefined): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id >= 1 && id <= MAX_RANK_ID ? id : null;
}

/** Un filtro que no sirve se ignora. */
export function parseScrimFilters(params: Record<string, string | string[] | undefined>) {
  const day = firstParam(params.fecha);
  const timeZone = firstParam(params.zona);
  return {
    minRankId: rankId(firstParam(params.rango_min)),
    maxRankId: rankId(firstParam(params.rango_max)),
    day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null,
    timeZone: isTimeZone(timeZone) ? timeZone : null,
  } satisfies ScrimFilters;
}

/** Si la scrim pasa los filtros; hostRankId es el rango promedio del anfitrión. */
export function matchesFilters(
  { startsAt }: { startsAt: string },
  hostRankId: number | null,
  { minRankId, maxRankId, day, timeZone }: ScrimFilters,
): boolean {
  if (minRankId !== null || maxRankId !== null) {
    if (hostRankId === null) return false;
    if (minRankId !== null && hostRankId < minRankId) return false;
    if (maxRankId !== null && hostRankId > maxRankId) return false;
  }
  if (day) {
    const local = toLocalDateTime(startsAt, timeZone ?? undefined).slice(0, 10);
    if (local !== day) return false;
  }
  return true;
}
