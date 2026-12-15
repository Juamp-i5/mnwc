import { describe, expect, it } from "vitest";
import { stripMatches, type StripCandidate } from "@/lib/tournaments/strip";

const NOW = new Date("2026-12-05T20:00:00Z");
const TOURNAMENT_START = "2026-12-05T15:00:00Z";

function match(
  id: number,
  state: StripCandidate["state"],
  scheduledAt: string | null,
  readyAt: string | null = state === "listo" ? "2026-12-05T15:00:00Z" : null,
): StripCandidate {
  return { id, state, scheduledAt, readyAt, tournamentStartsAt: TOURNAMENT_START };
}

describe("stripMatches", () => {
  it("marca en juego el partido listo cuya hora pasó hace menos de 3 horas", () => {
    const result = stripMatches(
      [
        match(1, "listo", "2026-12-05T19:30:00Z"),
        match(2, "listo", "2026-12-05T17:00:00Z"),
      ],
      NOW,
    );
    expect(result).toHaveLength(2);
    expect(result.every((m) => m.live)).toBe(true);
  });

  it("descarta el partido listo cuya hora pasó hace más de 3 horas", () => {
    const result = stripMatches(
      [
        match(1, "listo", "2026-12-05T16:59:00Z"),
        match(2, "listo", "2026-12-02T20:00:00Z", "2026-12-02T15:00:00Z"),
      ],
      NOW,
    );
    expect(result).toEqual([]);
  });

  it("marca en juego el partido listo sin hora que quedó listo hace poco", () => {
    const result = stripMatches([match(1, "listo", null, "2026-12-05T19:00:00Z")], NOW);
    expect(result).toEqual([
      expect.objectContaining({ id: 1, live: true, time: "2026-12-05T19:00:00.000Z" }),
    ]);
  });

  it("marca en juego el partido programado antes que quedó listo tarde", () => {
    // Programado a las 14:00, la ronda anterior se alargó y quedó listo a las 17:30.
    const result = stripMatches(
      [match(1, "listo", "2026-12-05T14:00:00Z", "2026-12-05T17:30:00Z")],
      new Date("2026-12-05T17:40:00Z"),
    );
    expect(result).toEqual([expect.objectContaining({ id: 1, live: true })]);
  });

  it("usa el inicio del torneo si el partido listo no tiene hora", () => {
    const result = stripMatches(
      [
        {
          id: 1,
          state: "listo",
          scheduledAt: null,
          readyAt: "2026-12-05T18:00:00Z",
          tournamentStartsAt: "2026-12-05T21:00:00Z",
        },
      ],
      NOW,
    );
    expect(result).toEqual([
      expect.objectContaining({ id: 1, live: false, time: "2026-12-05T21:00:00.000Z" }),
    ]);
  });

  it("descarta los pendientes sin hora", () => {
    expect(stripMatches([match(1, "pendiente", null)], NOW)).toEqual([]);
  });

  it("deja como próximos los partidos con hora futura", () => {
    const [result] = stripMatches([match(1, "listo", "2026-12-05T22:00:00Z")], NOW);
    expect(result.live).toBe(false);
    expect(result.time).toBe("2026-12-05T22:00:00.000Z");
  });

  it("descarta pendientes cuya hora ya pasó", () => {
    const result = stripMatches(
      [
        match(2, "pendiente", "2026-12-05T18:00:00Z"),
        match(3, "pendiente", "2026-12-06T18:00:00Z"),
      ],
      NOW,
    );
    expect(result.map((m) => m.id)).toEqual([3]);
  });

  it("pone primero los que están en juego y luego los próximos por hora", () => {
    const result = stripMatches(
      [
        match(1, "pendiente", "2026-12-07T18:00:00Z"),
        match(2, "listo", "2026-12-06T01:00:00Z"),
        match(3, "listo", "2026-12-05T19:00:00Z"),
        match(4, "listo", null, "2026-12-05T19:30:00Z"),
      ],
      NOW,
    );
    expect(result.map((m) => m.id)).toEqual([3, 4, 2, 1]);
  });

  it("no repite un partido que llega dos veces", () => {
    const ready = match(1, "listo", null, "2026-12-05T19:00:00Z");
    const result = stripMatches([ready, { ...ready }], NOW);
    expect(result.map((m) => m.id)).toEqual([1]);
  });

  it("muestra como mucho el límite pedido", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      match(i + 1, "pendiente", `2026-12-${10 + i}T18:00:00Z`),
    );
    expect(stripMatches(many, NOW, 8)).toHaveLength(8);
  });
});
