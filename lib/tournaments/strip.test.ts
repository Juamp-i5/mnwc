import { describe, expect, it } from "vitest";
import { stripMatches, type StripCandidate } from "@/lib/tournaments/strip";

const NOW = new Date("2026-12-05T20:00:00Z");

function match(
  id: number,
  state: StripCandidate["state"],
  scheduledAt: string | null,
): StripCandidate {
  return { id, state, scheduledAt };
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
        match(2, "listo", "2026-12-02T20:00:00Z"),
      ],
      NOW,
    );
    expect(result).toEqual([]);
  });

  it("descarta los partidos sin hora", () => {
    const result = stripMatches(
      [match(1, "listo", null), match(2, "pendiente", null)],
      NOW,
    );
    expect(result).toEqual([]);
  });

  it("deja como próximos los partidos con hora futura", () => {
    const [result] = stripMatches([match(1, "listo", "2026-12-05T22:00:00Z")], NOW);
    expect(result.live).toBe(false);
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
      ],
      NOW,
    );
    expect(result.map((m) => m.id)).toEqual([3, 2, 1]);
  });

  it("muestra como mucho el límite pedido", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      match(i + 1, "pendiente", `2026-12-${10 + i}T18:00:00Z`),
    );
    expect(stripMatches(many, NOW, 8)).toHaveLength(8);
  });
});
