// Sin dependencias del servidor: el logo de cada rango para mostrarlo junto al texto.

/*
  Logos simplificados del cliente de League of Legends (CommunityDragon,
  rcp-fe-lol-static-assets/images/ranked-mini-crests), copiados en
  public/ranks. «Gran Maestro» va antes que «Maestro» para no confundirlos.
*/
const CRESTS: [league: string, file: string][] = [
  ["Gran Maestro", "grandmaster"],
  ["Maestro", "master"],
  ["Challenger", "challenger"],
  ["Diamante", "diamond"],
  ["Esmeralda", "emerald"],
  ["Platino", "platinum"],
  ["Oro", "gold"],
  ["Plata", "silver"],
  ["Bronce", "bronze"],
  ["Hierro", "iron"],
  ["Sin clasificar", "unranked"],
];

/** El logo del rango escrito como «Oro IV» o «Gran Maestro»; null si no es un rango. */
export function rankCrest(rank: string): string | null {
  const found = CRESTS.find(([league]) => rank.startsWith(league));
  return found ? `/ranks/${found[1]}.svg` : null;
}

export type RankRow = { id: number; league: string };
export type LeagueOption = { value: number; league: string };
export type RankEdge = "min" | "max";

/*
  Una opción por liga, sin divisiones. Se guarda el id de un rango: «desde Oro»
  es Oro IV (la división más baja) y «hasta Oro», Oro I (la más alta).
  ranks va ordenado por id, de Hierro IV a Challenger.
*/
export function leagueOptions(ranks: RankRow[], edge: RankEdge): LeagueOption[] {
  const byLeague = new Map<string, number>();
  for (const { id, league } of ranks) {
    if (edge === "max" || !byLeague.has(league)) byLeague.set(league, id);
  }
  return [...byLeague].map(([league, value]) => ({ value, league }));
}

export type RankOption = { value: number; text: string; league: string };

/*
  Las opciones del select: las ligas y, si lo guardado tiene una división que
  no es la de la orilla (un «desde Oro II» de antes), ese rango tal cual,
  después de su liga. Así guardar sin tocarlo no cambia el rango.
*/
export function rankOptions(
  ranks: (RankRow & { name: string })[],
  edge: RankEdge,
  current: number | null,
): RankOption[] {
  const options = leagueOptions(ranks, edge).map(({ value, league }) => ({ value, text: league, league }));
  const saved = ranks.find((rank) => rank.id === current);
  if (!saved || options.some((option) => option.value === saved.id)) return options;
  const at = options.findIndex((option) => option.league === saved.league) + 1;
  return options.toSpliced(at, 0, { value: saved.id, text: saved.name, league: saved.league });
}
