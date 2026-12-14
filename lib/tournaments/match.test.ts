import { describe, expect, it } from "vitest";
import {
  checkInWindow,
  describeMatchState,
  findTies,
  formatScore,
  groupName,
  roundName,
  stageRoundName,
  scoreOptions,
  tieOrder,
  toGames,
} from "@/lib/tournaments/match";

describe("roundName", () => {
  it.each([
    [3, 3, "Final"],
    [2, 3, "Semifinales"],
    [1, 3, "Cuartos de final"],
    [1, 4, "Octavos de final"],
    [1, 5, "Ronda 1"],
    [1, 1, "Final"],
  ])("ronda %i de %i es %s", (round, total, name) => {
    expect(roundName(round, total)).toBe(name);
  });
});

describe("describeMatchState", () => {
  it.each([
    ["pendiente", null, "Esperando rivales"],
    ["listo", null, "Por jugar"],
    ["en_revision", "reportes_distintos", "En revisión: los reportes no coinciden"],
    ["en_revision", "sin_reporte", "En revisión: no se reportó a tiempo"],
    ["en_revision", "sin_checkin", "En revisión: ningún equipo hizo check-in"],
    [
      "en_revision",
      "checkin_sin_hora",
      "En revisión: el partido no tenía hora y solo un equipo hizo check-in",
    ],
    ["confirmado", null, "Terminado"],
    ["bye", null, "Pasa sin jugar"],
    ["vacio", null, "No se juega"],
  ] as const)("%s (%s) es %s", (state, reason, text) => {
    expect(describeMatchState(state, reason)).toBe(text);
  });
});

describe("scoreOptions", () => {
  it.each([
    [1, ["1-0"]],
    [3, ["2-0", "2-1"]],
    [5, ["3-0", "3-1", "3-2"]],
  ])("mejor de %i", (bestOf, options) => {
    expect(scoreOptions(bestOf)).toEqual(options);
  });
});

describe("toGames", () => {
  it("pone los juegos del lado de cada equipo", () => {
    expect(toGames("2-1", { winnerIsA: true, bestOf: 3 })).toEqual({
      juegos_a: 2,
      juegos_b: 1,
      por_ausencia: false,
    });
    expect(toGames("2-1", { winnerIsA: false, bestOf: 3 })).toEqual({
      juegos_a: 1,
      juegos_b: 2,
      por_ausencia: false,
    });
  });

  it("por ausencia no lleva juegos", () => {
    expect(toGames("wo", { winnerIsA: true, bestOf: 5 })).toEqual({
      juegos_a: null,
      juegos_b: null,
      por_ausencia: true,
    });
  });

  it.each(["2-0", "3-3", "1-2", "x"])("rechaza %s en una BO5", (score) => {
    expect(toGames(score, { winnerIsA: true, bestOf: 5 })).toBeNull();
  });
});

describe("formatScore", () => {
  it.each([
    [{ juegos_a: 2, juegos_b: 1, por_ausencia: false }, "2-1"],
    [{ juegos_a: null, juegos_b: null, por_ausencia: true }, "W.O."],
    [{ juegos_a: null, juegos_b: null, por_ausencia: false }, null],
  ])("%j", (match, text) => {
    expect(formatScore(match)).toBe(text);
  });
});

describe("findTies", () => {
  it("agrupa a los que comparten posición en la misma etapa y grupo", () => {
    const row = (participantId: number, position: number, group = 1, stageId = 1) => ({
      participantId,
      position,
      group,
      stageId,
    });
    expect(
      findTies([row(1, 1), row(2, 2), row(3, 2), row(4, 2), row(5, 1, 2), row(6, 1, 2), row(7, 3)]),
    ).toEqual([
      { stageId: 1, group: 1, position: 2, participantIds: [2, 3, 4] },
      { stageId: 1, group: 2, position: 1, participantIds: [5, 6] },
    ]);
  });
});

describe("tieOrder", () => {
  it("ordena por el puesto que eligió el admin", () => {
    expect(tieOrder({ 10: 2, 20: 3, 30: 1 })).toEqual([30, 10, 20]);
  });

  it.each([
    [{ 10: 1, 20: 1 }],
    [{ 10: 1, 20: 3 }],
    [{ 10: 1 }],
  ])("rechaza %j", (places) => {
    expect(tieOrder(places)).toBeNull();
  });
});

describe("groupName", () => {
  it.each([
    [1, "Grupo A"],
    [2, "Grupo B"],
    [8, "Grupo H"],
  ])("%i es %s", (group, name) => {
    expect(groupName(group)).toBe(name);
  });
});

describe("stageRoundName", () => {
  it.each([
    ["round_robin", "principal", 2, 3, "Ronda 2"],
    ["eliminacion_directa", "principal", 2, 3, "Semifinales"],
    ["doble_eliminacion", "principal", 1, 3, "Ganadores, ronda 1"],
    ["doble_eliminacion", "principal", 3, 3, "Final de ganadores"],
    ["doble_eliminacion", "perdedores", 2, 4, "Perdedores, ronda 2"],
    ["doble_eliminacion", "perdedores", 4, 4, "Final de perdedores"],
    ["doble_eliminacion", "gran_final", 1, 2, "Gran final"],
    ["doble_eliminacion", "gran_final", 2, 2, "Reinicio de la gran final"],
  ] as const)("%s, %s, ronda %i de %i: %s", (stageType, bracket, round, total, name) => {
    expect(stageRoundName({ stageType, bracket, round }, total)).toBe(name);
  });
});

describe("checkInWindow", () => {
  const window = {
    checkInOpensAt: "2026-12-05T17:30:00Z",
    checkInClosesAt: "2026-12-05T18:15:00Z",
  };
  it.each([
    ["2026-12-05T17:00:00Z", "antes"],
    ["2026-12-05T17:30:00Z", "abierto"],
    ["2026-12-05T18:15:00Z", "abierto"],
    ["2026-12-05T18:16:00Z", "cerrado"],
  ] as const)("a las %s está %s", (now, expected) => {
    expect(checkInWindow(window, new Date(now))).toBe(expected);
  });

  it("sin sesión no se sabe", () => {
    expect(
      checkInWindow({ checkInOpensAt: null, checkInClosesAt: null }, new Date()),
    ).toBeNull();
  });
});
