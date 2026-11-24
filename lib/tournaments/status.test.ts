import { describe, expect, it } from "vitest";
import { describeStatus, type TournamentState } from "@/lib/tournaments/status";

const dates = {
  opensAt: "2026-12-01T00:00:00+00:00",
  closesAt: "2026-12-10T00:00:00+00:00",
};

function at(state: TournamentState, now: string) {
  return describeStatus({ state, ...dates }, new Date(now));
}

describe("describeStatus", () => {
  it.each([
    ["2026-11-30T23:59:59Z", "Inscripciones próximamente"],
    ["2026-12-01T00:00:00Z", "Inscripciones abiertas"],
    ["2026-12-09T23:59:59Z", "Inscripciones abiertas"],
    ["2026-12-10T00:00:00Z", "Inscripciones cerradas"],
  ])("publicado a las %s: %s", (now, expected) => {
    expect(at("publicado", now)).toBe(expected);
  });

  it.each([
    ["borrador", "Borrador"],
    ["en_curso", "En curso"],
    ["finalizado", "Finalizado"],
    ["cancelado", "Cancelado"],
  ] as const)("%s no depende de las fechas", (state, expected) => {
    expect(at(state, "2026-12-05T00:00:00Z")).toBe(expected);
  });
});
