// Llaves propias (D19): funciones puras. La base valida la forma al guardar.

type SeedInput = {
  registrationId: number;
  /** Rango de cada titular inscrito; null si no está clasificado. */
  starterRankIds: (number | null)[];
};

function averageRank(rankIds: (number | null)[]) {
  const ranked = rankIds.filter((id) => id !== null);
  if (ranked.length === 0) return -Infinity;
  return ranked.reduce((sum, id) => sum + id, 0) / ranked.length;
}

/**
 * Siembra por rango promedio de los titulares; en empate, por orden de
 * inscripción, que es el orden en que llegan [S34]. Devuelve los ids de
 * inscripción de la semilla 1 en adelante.
 */
export function seedTeams(teams: SeedInput[]): number[] {
  return teams
    .map((team, order) => ({ team, order, rank: averageRank(team.starterRankIds) }))
    .sort((x, y) => y.rank - x.rank || x.order - y.order)
    .map(({ team }) => team.registrationId);
}

export type BracketMatch = {
  clave: number;
  ronda: number;
  posicion: number;
  /** Semillas de la primera ronda; null si llega de otro partido o es bye. */
  a: number | null;
  b: number | null;
  /** Clave del partido al que pasa el ganador; null en la final. */
  ganador: number | null;
  lado_ganador: "a" | "b" | null;
};

/** Orden de semillas que separa a las mejores: 1, 8, 4, 5, 2, 7, 3, 6. */
function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const next = order.length * 2 + 1;
    order = order.flatMap((seed) => [seed, next - seed]);
  }
  return order;
}

/**
 * Eliminación directa. La llave es la potencia de 2 que alcanza a todos; las
 * semillas que faltan son byes de las mejores. Los partidos van por ronda.
 */
export function singleElimination(teamCount: number): BracketMatch[] {
  if (!Number.isInteger(teamCount) || teamCount < 2) {
    throw new Error("Una llave necesita al menos 2 equipos");
  }
  const size = 2 ** Math.ceil(Math.log2(teamCount));
  const order = seedOrder(size).map((seed) => (seed <= teamCount ? seed : null));
  const rounds = Math.log2(size);

  const matches: BracketMatch[] = [];
  let firstOfRound = 1;
  for (let round = 1; round <= rounds; round++) {
    const count = size / 2 ** round;
    const firstOfNext = firstOfRound + count;
    for (let position = 1; position <= count; position++) {
      const isLast = round === rounds;
      matches.push({
        clave: firstOfRound + position - 1,
        ronda: round,
        posicion: position,
        a: round === 1 ? order[2 * position - 2] : null,
        b: round === 1 ? order[2 * position - 1] : null,
        ganador: isLast ? null : firstOfNext + Math.ceil(position / 2) - 1,
        lado_ganador: isLast ? null : position % 2 === 1 ? "a" : "b",
      });
    }
    firstOfRound = firstOfNext;
  }
  return matches;
}

/** Lo que recibe iniciar_torneo, a partir de la siembra. */
export function startPayload(
  seededRegistrationIds: number[],
  { bestOf, finalBestOf }: { bestOf: number; finalBestOf: number },
) {
  return {
    mejor_de: bestOf,
    mejor_de_final: finalBestOf,
    participantes: seededRegistrationIds.map((id, index) => ({
      inscripcion_id: id,
      semilla: index + 1,
    })),
    partidos: singleElimination(seededRegistrationIds.length),
  };
}
