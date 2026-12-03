import { describe, expect, it } from "vitest";
import { ageOn, mainRole, mainTeam, shortList } from "@/lib/profile/banner";

describe("ageOn", () => {
  it.each([
    ["2008-05-20", "2026-12-02", 18],
    ["2008-05-20", "2026-05-19", 17],
    ["2008-05-20", "2026-05-20", 18],
    // Nacido el 29 de febrero: en años no bisiestos cumple el 1 de marzo.
    ["2008-02-29", "2026-02-28", 17],
    ["2008-02-29", "2026-03-01", 18],
  ])("nacido el %s, el %s tiene %i", (birth, today, age) => {
    expect(ageOn(birth, today)).toBe(age);
  });
});

const team = (name: string, type: "titular" | "suplente" | "staff" | "sin_asignar") => ({
  name,
  type,
  role: null,
});

describe("mainTeam", () => {
  it("es el primero donde juega, aunque antes haya entrado como staff", () => {
    expect(
      mainTeam([team("Academia", "staff"), team("Rojo", "suplente"), team("Azul", "titular")])
        ?.name,
    ).toBe("Rojo");
  });

  it("si no juega en ninguno, el primero al que entró", () => {
    expect(mainTeam([team("Academia", "sin_asignar"), team("Rojo", "staff")])?.name).toBe(
      "Academia",
    );
  });

  it("sin equipos no hay principal", () => {
    expect(mainTeam([])).toBeNull();
  });
});

describe("mainRole", () => {
  it("el primero de su ficha de fichajes", () => {
    expect(mainRole(["support", "mid"], { role: "top" })).toBe("support");
  });

  it("sin ficha, el de su equipo principal", () => {
    expect(mainRole([], { role: "jungla" })).toBe("jungla");
  });

  it("sin ficha ni rol en el equipo, ninguno", () => {
    expect(mainRole([], { role: null })).toBeNull();
    expect(mainRole([], null)).toBeNull();
  });
});

describe("shortList", () => {
  it("muestra hasta dos y cuenta el resto, sin perder la lista completa", () => {
    expect(shortList(["Español", "Inglés", "Francés", "Portugués"])).toEqual({
      shown: "Español, Inglés",
      more: 2,
      full: "Español, Inglés, Francés y Portugués",
    });
  });

  it("si caben, no recorta", () => {
    expect(shortList(["Español", "Inglés"])).toEqual({
      shown: "Español, Inglés",
      more: 0,
      full: "Español e Inglés",
    });
    expect(shortList(["Tarde"])).toEqual({ shown: "Tarde", more: 0, full: "Tarde" });
  });
});
