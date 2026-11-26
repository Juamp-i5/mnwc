// Llaves propias (D19): funciones puras. La base valida la forma al guardar.

import { type StartableFormat } from "@/lib/tournaments/options";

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

export type RoundRobinMatch = {
  clave: number;
  grupo: number;
  ronda: number;
  posicion: number;
  a: number;
  b: number;
  ganador: null;
};

/**
 * Todos contra todos en un grupo, por el método del círculo: la semilla 1
 * queda fija y las demás giran. Con un número impar, cada ronda descansa uno.
 */
export function roundRobin(teamCount: number, group = 1): RoundRobinMatch[] {
  if (!Number.isInteger(teamCount) || teamCount < 2) {
    throw new Error("Un round robin necesita al menos 2 equipos");
  }
  let seats: (number | null)[] = Array.from({ length: teamCount }, (_, i) => i + 1);
  if (teamCount % 2 === 1) seats.push(null);

  const matches: RoundRobinMatch[] = [];
  for (let round = 1; round < seats.length; round++) {
    let position = 0;
    for (let i = 0; i < seats.length / 2; i++) {
      const [a, b] = [seats[i], seats[seats.length - 1 - i]];
      if (a === null || b === null) continue;
      position++;
      matches.push({
        clave: matches.length + 1,
        grupo: group,
        ronda: round,
        posicion: position,
        a,
        b,
        ganador: null,
      });
    }
    seats = [seats[0], seats[seats.length - 1], ...seats.slice(1, -1)];
  }
  return matches;
}


/**
 * Fase de grupos: tantos grupos como hagan falta para no pasar de groupSize,
 * repartidos en serpiente por semilla (1 a A, 2 a B, … y de regreso), y un
 * round robin en cada uno. Los grupos juegan sus rondas a la par.
 */
export function groupStage(teamCount: number, groupSize: number) {
  const groups = Math.ceil(teamCount / groupSize);
  const participants = Array.from({ length: teamCount }, (_, index) => {
    const lap = Math.floor(index / groups);
    const offset = index % groups;
    return { semilla: index + 1, grupo: lap % 2 === 0 ? offset + 1 : groups - offset };
  });

  const matches: RoundRobinMatch[] = [];
  for (let group = 1; group <= groups; group++) {
    const members = participants
      .filter(({ grupo }) => grupo === group)
      .map(({ semilla }) => semilla);
    for (const match of roundRobin(members.length, group)) {
      matches.push({
        ...match,
        clave: matches.length + 1,
        a: members[match.a - 1],
        b: members[match.b - 1],
      });
    }
  }
  return { groups, participants, matches };
}

type Qualified = { registrationId: number; group: number; position: number };

/** Siembra del playoff: los 1.º de cada grupo, luego los 2.º, y así. */
export function playoffSeeding(qualified: Qualified[]): number[] {
  return qualified
    .toSorted((x, y) => x.position - y.position || x.group - y.group)
    .map(({ registrationId }) => registrationId);
}

/** Lo que recibe iniciar_torneo, a partir de la siembra. */
export function startPayload(
  seededRegistrationIds: number[],
  {
    bestOf,
    finalBestOf,
    format,
    groupSize,
  }: {
    bestOf: number;
    finalBestOf: number;
    format: StartableFormat;
    /** Solo con formato de grupos. */
    groupSize?: number;
  },
) {
  const participantes = seededRegistrationIds.map((id, index) => ({
    inscripcion_id: id,
    semilla: index + 1,
  }));
  if (format === "grupos") {
    if (!groupSize) throw new Error("Falta el tamaño de grupo");
    const stage = groupStage(seededRegistrationIds.length, groupSize);
    return {
      mejor_de: bestOf,
      mejor_de_final: bestOf,
      grupos: stage.groups,
      participantes: stage.participants.map(({ semilla, grupo }) => ({
        inscripcion_id: seededRegistrationIds[semilla - 1],
        semilla,
        grupo,
      })),
      partidos: stage.matches,
    };
  }
  if (format === "round_robin") {
    return {
      mejor_de: bestOf,
      mejor_de_final: bestOf,
      grupos: 1,
      participantes: participantes.map((p) => ({ ...p, grupo: 1 })),
      partidos: roundRobin(seededRegistrationIds.length),
    };
  }
  return {
    mejor_de: bestOf,
    mejor_de_final: finalBestOf,
    participantes,
    partidos: singleElimination(seededRegistrationIds.length),
  };
}
