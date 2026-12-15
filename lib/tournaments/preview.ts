// Vista previa de un torneo al crearlo: las mismas llaves que arma
// iniciar_torneo (bracket.ts), con semillas en vez de equipos. Sin servidor.

import {
  doubleElimination,
  groupStage,
  playInSplit,
  playoffSeeding,
  roundRobin,
  singleElimination,
  swissFirstRound,
  type BracketMatch,
} from "@/lib/tournaments/bracket";
import { groupName, roundName, stageRoundName } from "@/lib/tournaments/match";
import {
  MAX_GROUP_SIZE,
  MAX_TEAMS,
  MIN_GROUP_SIZE,
  MIN_TEAMS,
  type Format,
} from "@/lib/tournaments/options";

/** Hasta aquí se arma la tabla de cruces del round robin; con más no se dibuja. */
export const MAX_LEAGUE_GRID = 12;

/** Quién ocupa un lugar de un partido. */
export type Slot =
  | { kind: "seed"; seed: number }
  | { kind: "winner"; match: number }
  | { kind: "loser"; match: number }
  | { kind: "qualified"; group: number; position: number }
  | { kind: "playIn" }
  | { kind: "bye" }
  | { kind: "open" };

export type PreviewMatch = {
  /** El número con el que lo nombran los lugares que llegan de él (P1, P2…). */
  id: number;
  round: number;
  a: Slot;
  b: Slot;
  /** Partido al que pasa el ganador dentro de la misma sección. */
  next: number | null;
};

export type BracketSection = {
  title: string;
  /** Nombre de cada ronda, de la primera a la última. */
  rounds: string[];
  matches: PreviewMatch[];
};

export type PreviewPhase =
  | { kind: "bracket"; title: string; teams: number; sections: BracketSection[] }
  | {
      kind: "groups";
      title: string;
      groups: { name: string; seeds: number[] }[];
      qualifiers: number;
      matches: number;
    }
  | { kind: "swiss"; title: string; teams: number; rounds: number; firstRound: PreviewMatch[] }
  | {
      kind: "league";
      title: string;
      teams: number;
      rounds: number;
      matches: number;
      /** Ronda en que se cruzan i y j; null en la diagonal. */
      grid: (number | null)[][];
    };

export type Preview = { phases: PreviewPhase[] } | { error: string };

/** El texto de un lugar; `names` es la lista de equipos de ejemplo por semilla. */
export function slotLabel(slot: Slot, names: string[]): string {
  switch (slot.kind) {
    case "seed":
      return names[slot.seed - 1] ?? `Semilla ${slot.seed}`;
    case "winner":
      return `Ganador de P${slot.match}`;
    case "loser":
      return `Perdedor de P${slot.match}`;
    case "qualified":
      return `${slot.position}.º del ${groupName(slot.group)}`;
    case "playIn":
      return "Ganador de play-in";
    case "bye":
      return "Pasa directo";
    case "open":
      return "Por definir";
  }
}

type Linked = Pick<BracketMatch, "clave" | "ronda" | "a" | "b" | "ganador" | "lado_ganador"> & {
  perdedor?: number | null;
  lado_perdedor?: "a" | "b" | null;
};

/**
 * De partidos con claves a partidos con lugares: cada lugar dice de qué
 * partido llega. `seat` traduce la semilla de la primera ronda.
 */
function toSections(
  all: Linked[],
  groups: { title: string; matches: Linked[]; roundTitle: (round: number, total: number) => string }[],
  seat: (seed: number) => Slot,
): BracketSection[] {
  const feeders = new Map<string, Slot>();
  for (const match of all) {
    // Con bye, el equipo pasa tal cual y nadie baja a perdedores.
    const byeSeed = match.ronda === 1 && (match.a === null) !== (match.b === null) ? (match.a ?? match.b) : null;
    if (match.ganador !== null && match.lado_ganador) {
      feeders.set(
        `${match.ganador}${match.lado_ganador}`,
        byeSeed !== null ? seat(byeSeed) : { kind: "winner", match: match.clave },
      );
    }
    if (match.perdedor && match.lado_perdedor) {
      feeders.set(
        `${match.perdedor}${match.lado_perdedor}`,
        byeSeed !== null ? { kind: "bye" } : { kind: "loser", match: match.clave },
      );
    }
  }
  const slot = (match: Linked, side: "a" | "b"): Slot => {
    const seed = match[side];
    if (seed !== null) return seat(seed);
    // En la primera ronda, un lugar sin semilla ni partido previo es un bye.
    return feeders.get(`${match.clave}${side}`) ?? (match.ronda === 1 ? { kind: "bye" } : { kind: "open" });
  };

  return groups.map(({ title, matches, roundTitle }) => {
    const total = Math.max(...matches.map(({ ronda }) => ronda));
    const keys = new Set(matches.map(({ clave }) => clave));
    return {
      title,
      rounds: Array.from({ length: total }, (_, i) => roundTitle(i + 1, total)),
      matches: matches.map((match) => ({
        id: match.clave,
        round: match.ronda,
        a: slot(match, "a"),
        b: slot(match, "b"),
        next: match.ganador !== null && keys.has(match.ganador) ? match.ganador : null,
      })),
    };
  });
}

/** Corre los números de los partidos para seguir los de una fase anterior. */
function shift(matches: BracketMatch[], by: number): BracketMatch[] {
  const move = (clave: number | null) => (clave === null ? null : clave + by);
  return matches.map((m) => ({ ...m, clave: m.clave + by, ganador: move(m.ganador) }));
}

function single(
  teams: number,
  title: string,
  seat: (seed: number) => Slot,
  firstId = 1,
): PreviewPhase {
  const matches = shift(singleElimination(teams), firstId - 1);
  return {
    kind: "bracket",
    title,
    teams,
    sections: toSections(matches, [{ title: "Llave", matches, roundTitle: roundName }], seat),
  };
}

function double(teams: number): PreviewPhase {
  const matches = doubleElimination(teams);
  const side = (llave: "principal" | "perdedores" | "gran_final") =>
    matches.filter((match) => match.llave === llave);
  const name = (llave: "principal" | "perdedores" | "gran_final") => (round: number, total: number) =>
    stageRoundName({ stageType: "doble_eliminacion", bracket: llave, round }, total);
  return {
    kind: "bracket",
    title: "Doble eliminación",
    teams,
    sections: toSections(
      matches,
      [
        { title: "Llave de ganadores", matches: side("principal"), roundTitle: name("principal") },
        { title: "Llave de perdedores", matches: side("perdedores"), roundTitle: name("perdedores") },
        { title: "Gran final", matches: side("gran_final"), roundTitle: name("gran_final") },
      ],
      (seed) => ({ kind: "seed", seed }),
    ),
  };
}

function groups(teams: number, groupSize: number, qualifiers: number): Preview {
  if (!(groupSize >= MIN_GROUP_SIZE && groupSize <= MAX_GROUP_SIZE)) {
    return { error: `Cada grupo debe tener de ${MIN_GROUP_SIZE} a ${MAX_GROUP_SIZE} equipos.` };
  }
  if (!(qualifiers >= 1)) return { error: "Escribe cuántos pasan por grupo." };
  const stage = groupStage(teams, groupSize);
  const members = Array.from({ length: stage.groups }, (_, i) =>
    stage.participants.filter(({ grupo }) => grupo === i + 1).map(({ semilla }) => semilla),
  );
  const smallest = Math.min(...members.map((seeds) => seeds.length));
  if (qualifiers >= smallest) {
    return {
      error: `Con ${teams} equipos hay grupos de ${smallest}: no pueden pasar ${qualifiers} por grupo.`,
    };
  }

  if (members.length * qualifiers < 2) {
    return { error: "Con un solo grupo deben pasar al menos 2 equipos para jugar la llave." };
  }

  // Los clasificados, sembrados como al cerrar la etapa: 1.º de cada grupo, luego los 2.º…
  const qualified = members.flatMap((_, g) =>
    Array.from({ length: qualifiers }, (_, p) => ({ group: g + 1, position: p + 1 })),
  );
  const order = playoffSeeding(
    qualified.map((q, index) => ({ registrationId: index, group: q.group, position: q.position })),
  ).map((index) => qualified[index]);

  return {
    phases: [
      {
        kind: "groups",
        title: "Fase 1 · Grupos",
        groups: members.map((seeds, i) => ({ name: groupName(i + 1), seeds })),
        qualifiers,
        matches: stage.matches.length,
      },
      single(order.length, "Fase 2 · Eliminación directa", (seed) => ({
        kind: "qualified",
        ...order[seed - 1],
      })),
    ],
  };
}

function playIns(teams: number): Preview {
  if (2 ** Math.floor(Math.log2(teams)) === teams) {
    return {
      error: `Con ${teams} equipos la llave queda completa y no hay play-ins. Prueba con 6, 12 o 24.`,
    };
  }
  const { size, direct, playIn } = playInSplit(teams);
  // La mejor contra la peor, como en startPayload.
  const firstRound: PreviewMatch[] = Array.from({ length: playIn.length / 2 }, (_, i) => ({
    id: i + 1,
    round: 1,
    a: { kind: "seed", seed: playIn[i] },
    b: { kind: "seed", seed: playIn[playIn.length - 1 - i] },
    next: null,
  }));
  return {
    phases: [
      {
        kind: "bracket",
        title: "Fase 1 · Play-ins",
        teams: playIn.length,
        sections: [{ title: "Play-ins", rounds: ["Play-in"], matches: firstRound }],
      },
      // Los ganadores entran por su semilla original, detrás de los directos.
      single(
        size,
        "Fase 2 · Eliminación directa",
        (seed) => (seed <= direct ? { kind: "seed", seed } : { kind: "playIn" }),
        firstRound.length + 1,
      ),
    ],
  };
}

function league(teams: number): PreviewPhase {
  // Con muchos equipos solo hacen falta los números: el método del círculo
  // juega n - 1 rondas con n par, n con n impar.
  if (teams > MAX_LEAGUE_GRID) {
    return {
      kind: "league",
      title: "Round robin",
      teams,
      rounds: teams % 2 === 0 ? teams - 1 : teams,
      matches: (teams * (teams - 1)) / 2,
      grid: [],
    };
  }
  const matches = roundRobin(teams);
  const grid: (number | null)[][] = Array.from({ length: teams }, () =>
    Array<number | null>(teams).fill(null),
  );
  for (const { a, b, ronda } of matches) {
    grid[a - 1][b - 1] = ronda;
    grid[b - 1][a - 1] = ronda;
  }
  return {
    kind: "league",
    title: "Round robin",
    teams,
    rounds: Math.max(...matches.map(({ ronda }) => ronda)),
    matches: matches.length,
    grid,
  };
}

function swiss(teams: number): PreviewPhase {
  return {
    kind: "swiss",
    title: "Suizo",
    teams,
    // Como en startPayload: las que hacen falta para que solo uno gane todas.
    rounds: Math.ceil(Math.log2(teams)),
    firstRound: swissFirstRound(teams).map(([a, b], i) => ({
      id: i + 1,
      round: 1,
      a: { kind: "seed", seed: a },
      b: b === null ? { kind: "bye" } : { kind: "seed", seed: b },
      next: null,
    })),
  };
}

/** Cómo queda el torneo con `teams` equipos, fase por fase. */
export function tournamentPreview(
  format: Format,
  teams: number,
  { groupSize = 4, qualifiers = 2 }: { groupSize?: number; qualifiers?: number } = {},
): Preview {
  if (!Number.isInteger(teams) || teams < MIN_TEAMS) {
    return { error: `Escribe un cupo de al menos ${MIN_TEAMS} equipos para ver la vista previa.` };
  }
  if (teams > MAX_TEAMS) return { error: `El cupo máximo es de ${MAX_TEAMS} equipos.` };
  switch (format) {
    case "eliminacion_directa":
      return {
        phases: [single(teams, "Eliminación directa", (seed) => ({ kind: "seed", seed }))],
      };
    case "doble_eliminacion":
      return { phases: [double(teams)] };
    case "grupos":
      return groups(teams, groupSize, qualifiers);
    case "play_ins":
      return playIns(teams);
    case "suizo":
      return { phases: [swiss(teams)] };
    case "round_robin":
      return { phases: [league(teams)] };
  }
}
