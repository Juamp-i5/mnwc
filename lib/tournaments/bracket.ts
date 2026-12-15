// Llaves propias (D19): funciones puras. La base valida la forma al guardar.

import { type Format } from "@/lib/tournaments/options";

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

export type DoubleEliminationMatch = Omit<BracketMatch, "lado_ganador"> & {
  llave: "principal" | "perdedores" | "gran_final";
  lado_ganador: "a" | "b" | null;
  /** Clave del partido al que baja el perdedor; null si queda eliminado. */
  perdedor: number | null;
  lado_perdedor: "a" | "b" | null;
};

const side = (position: number) => (position % 2 === 1 ? "a" : "b");

/**
 * Doble eliminación: la llave de ganadores es la de eliminación directa; sus
 * perdedores bajan a la de perdedores, que alterna rondas entre sí y rondas
 * contra los que bajan, y los campeones de cada una juegan la gran final. Con
 * reset, si gana el que viene de perdedores se juega otra. Los que bajan de
 * una ronda llegan en orden inverso para no repetir cruces enseguida.
 */
export function doubleElimination(
  teamCount: number,
  { reset = true }: { reset?: boolean } = {},
): DoubleEliminationMatch[] {
  const winners = singleElimination(teamCount);
  const rounds = Math.max(...winners.map(({ ronda }) => ronda));
  const size = 2 ** rounds;
  const loserRounds = 2 * (rounds - 1);

  // Claves: ganadores, perdedores ronda por ronda y gran final.
  const loserCount = (round: number) => size / 2 ** (Math.ceil(round / 2) + 1);
  const loserStart: number[] = [];
  let next = winners.length + 1;
  for (let round = 1; round <= loserRounds; round++) {
    loserStart[round] = next;
    next += loserCount(round);
  }
  const grandFinal = next;
  const resetMatch = reset ? grandFinal + 1 : null;
  const winnersCount = (round: number) => size / 2 ** round;

  const matches: DoubleEliminationMatch[] = winners.map((match) => {
    const { ronda, posicion } = match;
    const isFinal = ronda === rounds;
    let perdedor: number | null;
    let lado: "a" | "b" | null;
    if (rounds === 1) {
      [perdedor, lado] = [grandFinal, "b"];
    } else if (ronda === 1) {
      [perdedor, lado] = [loserStart[1] + Math.ceil(posicion / 2) - 1, side(posicion)];
    } else {
      const target = 2 * (ronda - 1);
      [perdedor, lado] = [loserStart[target] + winnersCount(ronda) - posicion, "b"];
    }
    return {
      ...match,
      llave: "principal",
      ganador: isFinal ? grandFinal : match.ganador,
      lado_ganador: isFinal ? "a" : match.lado_ganador,
      perdedor,
      lado_perdedor: lado,
    };
  });

  for (let round = 1; round <= loserRounds; round++) {
    for (let position = 1; position <= loserCount(round); position++) {
      let ganador: number;
      let lado: "a" | "b";
      if (round === loserRounds) {
        [ganador, lado] = [grandFinal, "b"];
      } else if (round % 2 === 1) {
        [ganador, lado] = [loserStart[round + 1] + position - 1, "a"];
      } else {
        [ganador, lado] = [loserStart[round + 1] + Math.ceil(position / 2) - 1, side(position)];
      }
      matches.push({
        clave: loserStart[round] + position - 1,
        llave: "perdedores",
        ronda: round,
        posicion: position,
        a: null,
        b: null,
        ganador,
        lado_ganador: lado,
        perdedor: null,
        lado_perdedor: null,
      });
    }
  }

  matches.push({
    clave: grandFinal,
    llave: "gran_final",
    ronda: 1,
    posicion: 1,
    a: null,
    b: null,
    ganador: resetMatch,
    lado_ganador: resetMatch ? "a" : null,
    perdedor: resetMatch,
    lado_perdedor: resetMatch ? "b" : null,
  });
  if (resetMatch) {
    matches.push({
      clave: resetMatch,
      llave: "gran_final",
      ronda: 2,
      posicion: 1,
      a: null,
      b: null,
      ganador: null,
      lado_ganador: null,
      perdedor: null,
      lado_perdedor: null,
    });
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
  // Copia y sort, no toSorted: también corre en el navegador (vista previa).
  return [...qualified]
    .sort((x, y) => x.position - y.position || x.group - y.group)
    .map(({ registrationId }) => registrationId);
}

type Pair = [number, number | null];

/** Suizo, ronda 1: la mitad de arriba contra la de abajo; descansa la última. */
export function swissFirstRound(teamCount: number): Pair[] {
  const playing = teamCount - (teamCount % 2);
  const half = playing / 2;
  const pairs: Pair[] = Array.from({ length: half }, (_, i) => [i + 1, i + 1 + half]);
  if (teamCount % 2 === 1) pairs.push([teamCount, null]);
  return pairs;
}

/**
 * Suizo, rondas siguientes: descansa el peor de la tabla que no haya
 * descansado y los demás se emparejan de arriba abajo sin repetir cruces,
 * bajando lo menos posible. Semillas en el orden de la tabla.
 */
export function swissPairing({
  ranking,
  played,
  byes,
}: {
  ranking: number[];
  played: [number, number][];
  byes: number[];
}): Pair[] {
  const met = new Set(played.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
  let rest = ranking;
  let bye: number | null = null;
  if (ranking.length % 2 === 1) {
    bye = ranking.toReversed().find((seed) => !byes.includes(seed)) ?? null;
    if (bye === null) throw new Error("Todos ya descansaron");
    rest = ranking.filter((seed) => seed !== bye);
  }

  const pair = (left: number[]): [number, number][] | null => {
    if (left.length === 0) return [];
    const [first, ...others] = left;
    for (const rival of others) {
      if (met.has(`${first}-${rival}`)) continue;
      const tail = pair(others.filter((seed) => seed !== rival));
      if (tail) return [[first, rival], ...tail];
    }
    return null;
  };
  const pairs = pair(rest);
  if (!pairs) throw new Error("No hay emparejamiento sin repetir cruces");
  return bye === null ? pairs : [...pairs, [bye, null]];
}

/** Lo que recibe generar_ronda. */
export function swissRoundPayload(pairs: Pair[]) {
  return {
    partidos: pairs.map(([a, b], index) => ({
      clave: index + 1,
      ronda: 1,
      posicion: index + 1,
      a,
      b,
    })),
  };
}

/**
 * Play-ins [S38]: la llave principal es la potencia de 2 que cabe; las mejores
 * semillas entran directo y las demás juegan una ronda por los lugares que
 * faltan.
 */
export function playInSplit(teamCount: number) {
  const size = 2 ** Math.floor(Math.log2(teamCount));
  if (size === teamCount) throw new Error("La llave queda completa sin play-ins");
  const direct = 2 * size - teamCount;
  return {
    size,
    direct,
    playIn: Array.from({ length: teamCount - direct }, (_, i) => direct + i + 1),
  };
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
    format: Format;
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
  if (format === "doble_eliminacion") {
    // Con reinicio de la gran final [S38].
    return {
      mejor_de: bestOf,
      mejor_de_final: finalBestOf,
      gran_final_reinicio: true,
      participantes,
      partidos: doubleElimination(seededRegistrationIds.length),
    };
  }
  if (format === "play_ins") {
    const { playIn } = playInSplit(seededRegistrationIds.length);
    return {
      mejor_de: bestOf,
      mejor_de_final: bestOf,
      participantes: playIn.map((seed, index) => ({
        inscripcion_id: seededRegistrationIds[seed - 1],
        semilla: index + 1,
      })),
      // La mejor contra la peor; cada partido es una final.
      partidos: Array.from({ length: playIn.length / 2 }, (_, i) => ({
        clave: i + 1,
        ronda: 1,
        posicion: i + 1,
        a: i + 1,
        b: playIn.length - i,
        ganador: null,
        lado_ganador: null,
      })),
    };
  }
  if (format === "suizo") {
    const teams = seededRegistrationIds.length;
    return {
      mejor_de: bestOf,
      mejor_de_final: bestOf,
      // Las que hacen falta para que solo uno pueda ganarlas todas.
      rondas: Math.ceil(Math.log2(teams)),
      participantes,
      ...swissRoundPayload(swissFirstRound(teams)),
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
