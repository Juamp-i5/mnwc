import { describe, expect, it } from "vitest";
import { slotLabel, tournamentPreview, type Preview } from "@/lib/tournaments/preview";

const NAMES = Array.from({ length: 64 }, (_, i) => `E${i + 1}`);

function phases(preview: Preview) {
  if ("error" in preview) throw new Error(preview.error);
  return preview.phases;
}

/** Los cruces de la primera ronda de una llave, con nombres. */
function firstRound(preview: Preview, phase = 0, section = 0) {
  const p = phases(preview)[phase];
  if (p.kind !== "bracket") throw new Error(`Fase ${p.kind}`);
  return p.sections[section].matches
    .filter(({ round }) => round === 1)
    .map(({ a, b }) => [slotLabel(a, NAMES), slotLabel(b, NAMES)]);
}

describe("tournamentPreview", () => {
  it("eliminación directa: una fase, las mejores semillas separadas", () => {
    const preview = tournamentPreview("eliminacion_directa", 8);
    expect(phases(preview)).toHaveLength(1);
    expect(firstRound(preview)).toEqual([
      ["E1", "E8"],
      ["E4", "E5"],
      ["E2", "E7"],
      ["E3", "E6"],
    ]);
  });

  it("eliminación directa con un número impar: las mejores pasan directo", () => {
    expect(firstRound(tournamentPreview("eliminacion_directa", 5))).toEqual([
      ["E1", "Pasa directo"],
      ["E4", "E5"],
      ["E2", "Pasa directo"],
      ["E3", "Pasa directo"],
    ]);
  });

  it("las rondas siguientes dicen de qué partido viene cada lugar", () => {
    const [phase] = phases(tournamentPreview("eliminacion_directa", 4));
    if (phase.kind !== "bracket") throw new Error();
    const final = phase.sections[0].matches.find(({ round }) => round === 2)!;
    expect([slotLabel(final.a, NAMES), slotLabel(final.b, NAMES)]).toEqual([
      "Ganador de P1",
      "Ganador de P2",
    ]);
    expect(phase.sections[0].rounds).toEqual(["Semifinales", "Final"]);
  });

  it("doble eliminación: ganadores, perdedores y gran final", () => {
    const [phase] = phases(tournamentPreview("doble_eliminacion", 4));
    if (phase.kind !== "bracket") throw new Error();
    expect(phase.sections.map(({ title }) => title)).toEqual([
      "Llave de ganadores",
      "Llave de perdedores",
      "Gran final",
    ]);
    const losers = phase.sections[1].matches[0];
    expect([slotLabel(losers.a, NAMES), slotLabel(losers.b, NAMES)]).toEqual([
      "Perdedor de P1",
      "Perdedor de P2",
    ]);
  });

  it("grupos: reparte en serpiente y la fase 2 cruza 1.º A contra 2.º B", () => {
    const preview = tournamentPreview("grupos", 8, { groupSize: 4, qualifiers: 2 });
    const [groups] = phases(preview);
    if (groups.kind !== "groups") throw new Error();
    expect(groups.groups.map(({ seeds }) => seeds)).toEqual([
      [1, 4, 5, 8],
      [2, 3, 6, 7],
    ]);
    expect(groups.qualifiers).toBe(2);
    expect(firstRound(preview, 1)).toEqual([
      ["1.º del Grupo A", "2.º del Grupo B"],
      ["1.º del Grupo B", "2.º del Grupo A"],
    ]);
  });

  it("grupos: no pasan más equipos de los que tiene el grupo más chico", () => {
    // 10 equipos en grupos de 4: quedan 4, 3 y 3; con 3 pasan todos los de 3.
    const preview = tournamentPreview("grupos", 10, { groupSize: 4, qualifiers: 3 });
    expect("error" in preview && preview.error).toBe(
      "Con 10 equipos hay grupos de 3: no pueden pasar 3 por grupo.",
    );
  });

  it("grupos: con un solo grupo deben pasar al menos 2 para la llave", () => {
    const preview = tournamentPreview("grupos", 4, { groupSize: 4, qualifiers: 1 });
    expect("error" in preview && preview.error).toBe(
      "Con un solo grupo deben pasar al menos 2 equipos para jugar la llave.",
    );
  });

  it("grupos: explica un tamaño de grupo fuera de rango", () => {
    const preview = tournamentPreview("grupos", 8, { groupSize: 2, qualifiers: 1 });
    expect("error" in preview && preview.error).toBe(
      "Cada grupo debe tener de 3 a 16 equipos.",
    );
  });

  it("play-ins: las peores semillas juegan por los lugares que faltan", () => {
    const preview = tournamentPreview("play_ins", 6);
    expect(phases(preview)).toHaveLength(2);
    expect(firstRound(preview, 0)).toEqual([
      ["E3", "E6"],
      ["E4", "E5"],
    ]);
    expect(firstRound(preview, 1)).toEqual([
      ["E1", "Ganador de play-in"],
      ["E2", "Ganador de play-in"],
    ]);
  });

  it("play-ins: la llave sigue la numeración, sin repetir partidos", () => {
    const [playIns, bracket] = phases(tournamentPreview("play_ins", 6));
    if (playIns.kind !== "bracket" || bracket.kind !== "bracket") throw new Error();
    expect(playIns.sections[0].matches.map(({ id }) => id)).toEqual([1, 2]);
    const main = bracket.sections[0].matches;
    expect(main.map(({ id }) => id)).toEqual([3, 4, 5]);
    const final = main.find(({ round }) => round === 2)!;
    expect([slotLabel(final.a, NAMES), slotLabel(final.b, NAMES)]).toEqual([
      "Ganador de P3",
      "Ganador de P4",
    ]);
    expect(main.filter(({ next }) => next === 5)).toHaveLength(2);
  });

  it("play-ins con una llave completa: no hay play-ins que mostrar", () => {
    const preview = tournamentPreview("play_ins", 8);
    expect("error" in preview && preview.error).toBe(
      "Con 8 equipos la llave queda completa y no hay play-ins. Prueba con 6, 12 o 24.",
    );
  });

  it("suizo: las rondas necesarias y la primera, mitad contra mitad", () => {
    const [phase] = phases(tournamentPreview("suizo", 6));
    if (phase.kind !== "swiss") throw new Error();
    expect(phase.rounds).toBe(3);
    expect(phase.firstRound.map(({ a, b }) => [slotLabel(a, NAMES), slotLabel(b, NAMES)])).toEqual([
      ["E1", "E4"],
      ["E2", "E5"],
      ["E3", "E6"],
    ]);
  });

  it("round robin: todos contra todos, con la ronda de cada cruce", () => {
    const [phase] = phases(tournamentPreview("round_robin", 4));
    if (phase.kind !== "league") throw new Error();
    expect(phase.rounds).toBe(3);
    expect(phase.matches).toBe(6);
    // Cada par se cruza una vez, en la misma ronda desde los dos lados.
    expect(phase.grid[0][3]).toBe(phase.grid[3][0]);
    expect(phase.grid[0][0]).toBeNull();
    expect(new Set(phase.grid[0].filter((r) => r !== null))).toEqual(new Set([1, 2, 3]));
  });

  it("no arma torneos más grandes que el cupo máximo", () => {
    expect(tournamentPreview("round_robin", 100000)).toEqual({
      error: "El cupo máximo es de 1024 equipos.",
    });
  });

  it("round robin grande: los números, sin la tabla de cruces", () => {
    const [phase] = phases(tournamentPreview("round_robin", 1024));
    if (phase.kind !== "league") throw new Error();
    expect(phase.matches).toBe((1024 * 1023) / 2);
    expect(phase.grid).toEqual([]);
  });

  it("explica un cupo que no alcanza para un torneo", () => {
    expect(tournamentPreview("suizo", 1)).toEqual({
      error: "Escribe un cupo de al menos 4 equipos para ver la vista previa.",
    });
  });
});
