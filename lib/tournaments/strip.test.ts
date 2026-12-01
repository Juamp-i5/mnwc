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
  it("marca en juego el partido listo cuya hora ya pasó o que no tiene hora", () => {
    const result = stripMatches(
      [
        match(1, "listo", "2026-12-05T19:30:00Z"),
        match(2, "listo", null),
      ],
      NOW,
    );
    expect(result).toHaveLength(2);
    expect(result.every((m) => m.live)).toBe(true);
  });

  it("deja como próximos los partidos con hora futura", () => {
    const [result] = stripMatches([match(1, "listo", "2026-12-05T22:00:00Z")], NOW);
    expect(result.live).toBe(false);
  });

  it("descarta pendientes sin hora y pendientes cuya hora ya pasó", () => {
    const result = stripMatches(
      [
        match(1, "pendiente", null),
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
