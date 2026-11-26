import { describe, expect, it } from "vitest";
import {
  seedTeams,
  singleElimination,
  startPayload,
} from "@/lib/tournaments/bracket";

describe("seedTeams", () => {
  it("ordena por rango promedio de los titulares, de mayor a menor", () => {
    expect(
      seedTeams([
        { registrationId: 1, starterRankIds: [10, 10, 10, 10, 10] },
        { registrationId: 2, starterRankIds: [20, 20, 20, 20, 20] },
        { registrationId: 3, starterRankIds: [15, 15, 15, 15, 16] },
      ]),
    ).toEqual([2, 3, 1]);
  });

  it("en empate, primero el que se inscribió antes", () => {
    expect(
      seedTeams([
        { registrationId: 1, starterRankIds: [12] },
        { registrationId: 2, starterRankIds: [14, 10] },
      ]),
    ).toEqual([1, 2]);
  });

  it("los titulares sin clasificar no cuentan; sin ninguno, va al final", () => {
    expect(
      seedTeams([
        { registrationId: 1, starterRankIds: [null, null] },
        { registrationId: 2, starterRankIds: [5, null] },
        { registrationId: 3, starterRankIds: [4, 6] },
      ]),
    ).toEqual([2, 3, 1]);
  });
});

describe("singleElimination", () => {
  it("con 5 equipos arma una llave de 8 con los byes para las mejores semillas", () => {
    expect(singleElimination(5)).toEqual([
      { clave: 1, ronda: 1, posicion: 1, a: 1, b: null, ganador: 5, lado_ganador: "a" },
      { clave: 2, ronda: 1, posicion: 2, a: 4, b: 5, ganador: 5, lado_ganador: "b" },
      { clave: 3, ronda: 1, posicion: 3, a: 2, b: null, ganador: 6, lado_ganador: "a" },
      { clave: 4, ronda: 1, posicion: 4, a: 3, b: null, ganador: 6, lado_ganador: "b" },
      { clave: 5, ronda: 2, posicion: 1, a: null, b: null, ganador: 7, lado_ganador: "a" },
      { clave: 6, ronda: 2, posicion: 2, a: null, b: null, ganador: 7, lado_ganador: "b" },
      { clave: 7, ronda: 3, posicion: 1, a: null, b: null, ganador: null, lado_ganador: null },
    ]);
  });

  it.each([2, 3, 4, 7, 8, 9, 16, 33, 100])(
    "con %i equipos cada uno empieza una vez y nunca se cruzan dos byes",
    (teams) => {
      const matches = singleElimination(teams);
      const firstRound = matches.filter(({ ronda }) => ronda === 1);
      const seeds = firstRound
        .flatMap(({ a, b }) => [a, b])
        .filter((seed) => seed !== null)
        .sort((x, y) => x - y);
      expect(seeds).toEqual(Array.from({ length: teams }, (_, i) => i + 1));
      expect(firstRound.every(({ a }) => a !== null)).toBe(true);

      const finals = matches.filter(({ ganador }) => ganador === null);
      expect(finals).toHaveLength(1);
      // Cada partido pasa a uno posterior.
      for (const { clave, ganador } of matches) {
        if (ganador !== null) expect(ganador).toBeGreaterThan(clave);
      }
    },
  );

  it("las dos mejores semillas solo se cruzan en la final", () => {
    const matches = singleElimination(16);
    const half = (seed: number) =>
      matches.findIndex(({ a, b }) => a === seed || b === seed) < 4;
    expect(half(1)).not.toBe(half(2));
  });

  it("no arma una llave con menos de 2 equipos", () => {
    expect(() => singleElimination(1)).toThrow();
  });
});

describe("startPayload", () => {
  it("arma lo que recibe iniciar_torneo", () => {
    expect(startPayload([30, 10], { bestOf: 3, finalBestOf: 5 })).toEqual({
      mejor_de: 3,
      mejor_de_final: 5,
      participantes: [
        { inscripcion_id: 30, semilla: 1 },
        { inscripcion_id: 10, semilla: 2 },
      ],
      partidos: [
        { clave: 1, ronda: 1, posicion: 1, a: 1, b: 2, ganador: null, lado_ganador: null },
      ],
    });
  });
});
