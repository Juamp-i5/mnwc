import { describe, expect, it } from "vitest";
import {
  describeProblem,
  missingStarters,
  type Problem,
} from "@/lib/tournaments/registration";

describe("describeProblem", () => {
  it.each([
    ["sin_cuenta", "no tiene cuenta de Riot vinculada en el servidor del torneo"],
    ["ya_inscrito", "ya está inscrito con otro equipo"],
    ["sin_rango", "su cuenta no está clasificada en SoloQ"],
    ["rango_bajo", "su rango es menor que el mínimo"],
    ["rango_alto", "su rango es mayor que el máximo"],
  ] as const)("explica %s", (problem, expected) => {
    expect(describeProblem(problem)).toBe(expected);
  });
});

describe("missingStarters", () => {
  const starter = (problem: Problem | null = null) =>
    ({ type: "titular", problem }) as const;
  const substitute = { type: "suplente", problem: null } as const;

  it("cuenta a los titulares que cumplen", () => {
    expect(missingStarters(Array(5).fill(starter()))).toBe(0);
    expect(missingStarters(Array(3).fill(starter()))).toBe(2);
    expect(missingStarters([])).toBe(5);
  });

  it("no cuenta a un titular con problemas ni a un suplente", () => {
    const four = Array(4).fill(starter());
    expect(missingStarters([...four, starter("sin_cuenta")])).toBe(1);
    expect(missingStarters([...four, substitute])).toBe(1);
  });
});
