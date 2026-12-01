import { firstParam } from "@/lib/search-params";

/** Columnas por las que se ordena, de mayor a menor. */
export const RANKING_SORTS = {
  jugadas: "Series",
  ganadas: "Ganadas",
  perdidas: "Perdidas",
  porcentaje: "% de victorias",
  podios: "Podios",
} as const;

export type RankingSort = keyof typeof RANKING_SORTS;

const DEFAULT_SORT: RankingSort = "ganadas";
// El nombre de un equipo tiene hasta 40 caracteres.
const MAX_QUERY = 40;

/** Un orden desconocido se ignora. */
export function parseRankingParams(params: {
  orden?: string | string[];
  q?: string | string[];
}): { sort: RankingSort; query: string } {
  const sort = firstParam(params.orden);
  return {
    sort:
      sort && Object.hasOwn(RANKING_SORTS, sort)
        ? (sort as RankingSort)
        : DEFAULT_SORT,
    query: (firstParam(params.q) ?? "").trim().slice(0, MAX_QUERY),
  };
}

/** Sin series no hay porcentaje: 0 % diría que perdió todas. */
export function formatWinRate(value: number | null): string {
  return value === null ? "—" : `${value} %`;
}
