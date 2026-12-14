// Sin dependencias del servidor: lo usan páginas y acciones.

const STATES = {
  pendiente: "Esperando rivales",
  listo: "Por jugar",
  en_revision: "En revisión",
  confirmado: "Terminado",
  bye: "Pasa sin jugar",
  vacio: "No se juega",
} as const;

export type MatchState = keyof typeof STATES;

const REVIEW_REASONS = {
  reportes_distintos: "los reportes no coinciden",
  sin_reporte: "no se reportó a tiempo",
  sin_checkin: "ningún equipo hizo check-in",
  checkin_sin_hora: "el partido no tenía hora y solo un equipo hizo check-in",
} as const;

export type ReviewReason = keyof typeof REVIEW_REASONS;

export function describeMatchState(
  state: MatchState,
  reason: ReviewReason | null,
): string {
  return state === "en_revision" && reason
    ? `${STATES[state]}: ${REVIEW_REASONS[reason]}`
    : STATES[state];
}

const NAMED_ROUNDS = ["Final", "Semifinales", "Cuartos de final", "Octavos de final"];

/** Nombre de una ronda de eliminación directa según cuántas faltan. */
export function roundName(round: number, totalRounds: number): string {
  return NAMED_ROUNDS[totalRounds - round] ?? `Ronda ${round}`;
}

export type BracketSide = "principal" | "perdedores" | "gran_final";

/** Nombre de la ronda según la etapa y, en doble eliminación, la llave. */
export function stageRoundName(
  {
    stageType,
    bracket,
    round,
  }: { stageType: string; bracket: BracketSide; round: number },
  totalRounds: number,
): string {
  if (stageType === "eliminacion_directa") return roundName(round, totalRounds);
  if (stageType !== "doble_eliminacion") return `Ronda ${round}`;
  if (bracket === "gran_final") {
    return round === 1 ? "Gran final" : "Reinicio de la gran final";
  }
  const name = bracket === "principal" ? "ganadores" : "perdedores";
  return round === totalRounds
    ? `Final de ${name}`
    : `${name[0].toUpperCase()}${name.slice(1)}, ronda ${round}`;
}

/** Marcadores posibles del ganador al perdedor, como "2-1". */
export function scoreOptions(bestOf: number): string[] {
  const majority = Math.floor(bestOf / 2) + 1;
  return Array.from({ length: majority }, (_, lost) => `${majority}-${lost}`);
}

export const WALKOVER = "wo";

/**
 * Del marcador elegido ("2-1" o "wo") a las columnas del partido, que guardan
 * los juegos por lado. null si el marcador no corresponde al mejor de.
 */
export function toGames(
  score: string,
  { winnerIsA, bestOf }: { winnerIsA: boolean; bestOf: number },
) {
  if (score === WALKOVER) {
    return { juegos_a: null, juegos_b: null, por_ausencia: true };
  }
  if (!scoreOptions(bestOf).includes(score)) return null;
  const [won, lost] = score.split("-").map(Number);
  return {
    juegos_a: winnerIsA ? won : lost,
    juegos_b: winnerIsA ? lost : won,
    por_ausencia: false,
  };
}

export function formatScore({
  juegos_a,
  juegos_b,
  por_ausencia,
}: {
  juegos_a: number | null;
  juegos_b: number | null;
  por_ausencia: boolean;
}): string | null {
  if (por_ausencia) return "W.O.";
  return juegos_a === null || juegos_b === null ? null : `${juegos_a}-${juegos_b}`;
}

type Ranked = { stageId: number; group: number | null; position: number; participantId: number };

/** Empates que siguen en la tabla: los que comparten posición en su grupo. */
export function findTies(standings: Ranked[]) {
  const buckets = Map.groupBy(
    standings,
    ({ stageId, group, position }) => `${stageId}:${group}:${position}`,
  );
  return [...buckets.values()]
    .filter((rows) => rows.length > 1)
    .map((rows) => ({
      stageId: rows[0].stageId,
      group: rows[0].group,
      position: rows[0].position,
      participantIds: rows.map(({ participantId }) => participantId),
    }));
}

/**
 * Del puesto que el admin eligió para cada empatado al orden que guarda la
 * base. null si los puestos no son 1, 2, … sin repetir.
 */
export function tieOrder(places: Record<number, number>): number[] | null {
  const entries = Object.entries(places).map(([id, place]) => [Number(id), place]);
  if (entries.length < 2) return null;
  const sorted = entries.toSorted((x, y) => x[1] - y[1]);
  if (!sorted.every(([, place], index) => place === index + 1)) return null;
  return sorted.map(([id]) => id);
}

/** Grupo 1 es A, 2 es B… */
export function groupName(group: number): string {
  return `Grupo ${String.fromCharCode(64 + group)}`;
}

/** En qué momento del check-in está el partido; null si no se conoce la ventana. */
export function checkInWindow(
  {
    checkInOpensAt,
    checkInClosesAt,
  }: { checkInOpensAt: string | null; checkInClosesAt: string | null },
  now: Date,
): "antes" | "abierto" | "cerrado" | null {
  if (!checkInOpensAt || !checkInClosesAt) return null;
  const time = now.getTime();
  if (time < Date.parse(checkInOpensAt)) return "antes";
  return time <= Date.parse(checkInClosesAt) ? "abierto" : "cerrado";
}
