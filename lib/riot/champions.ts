// Campeones tal como los nombra Riot en las partidas (championName).

/** Versión de Data Dragon para los íconos (campeones e íconos de invocador). */
export const DDRAGON_VERSION = "16.23.1";
const DDRAGON = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img`;

/** Los que no salen bien separando el id en palabras. */
const NAMES: Record<string, string> = {
  MonkeyKing: "Wukong",
  FiddleSticks: "Fiddlesticks",
  Chogath: "Cho'Gath",
  Kaisa: "Kai'Sa",
  Khazix: "Kha'Zix",
  KogMaw: "Kog'Maw",
  RekSai: "Rek'Sai",
  Velkoz: "Vel'Koz",
  Belveth: "Bel'Veth",
  KSante: "K'Sante",
  DrMundo: "Dr. Mundo",
  Nunu: "Nunu y Willump",
  Renata: "Renata Glasc",
};

/** El nombre para mostrar: "LeeSin" es "Lee Sin". */
export function championName(id: string): string {
  return NAMES[id] ?? id.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/** En las partidas Riot escribe algunos ids distinto que en Data Dragon. */
const ICON_IDS: Record<string, string> = { FiddleSticks: "Fiddlesticks" };

export function championIconUrl(id: string): string {
  return `${DDRAGON}/champion/${ICON_IDS[id] ?? id}.png`;
}

export const PROFILE_ICONS_URL = `${DDRAGON}/profileicon`;
