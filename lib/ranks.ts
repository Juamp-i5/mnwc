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
