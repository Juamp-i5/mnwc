import { describe, expect, it } from "vitest";
import { describeStatus, isOpen, type TournamentState } from "@/lib/tournaments/status";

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

describe("isOpen", () => {
  const during = new Date("2026-12-05T00:00:00Z");

  it.each([
    ["2026-11-30T23:59:59Z", false],
    ["2026-12-01T00:00:00Z", true],
    ["2026-12-09T23:59:59Z", true],
    ["2026-12-10T00:00:00Z", false],
  ])("publicado a las %s: %s", (now, expected) => {
    expect(isOpen({ state: "publicado", ...dates }, new Date(now))).toBe(expected);
  });

  it.each(["borrador", "en_curso", "finalizado", "cancelado"] as const)(
    "%s no está abierto",
    (state) => expect(isOpen({ state, ...dates }, during)).toBe(false),
  );
});
