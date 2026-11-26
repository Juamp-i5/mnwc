import { describe, expect, it } from "vitest";
import {
  doubleElimination,
  playInSplit,
  swissFirstRound,
  swissPairing,
  groupStage,
  playoffSeeding,
  roundRobin,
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
    expect(startPayload([30, 10], {
        bestOf: 3,
        finalBestOf: 5,
        format: "eliminacion_directa",
      })).toEqual({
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

describe("roundRobin", () => {
  it("con 4 equipos juega 3 rondas, como el calendario de la base", () => {
    expect(roundRobin(4).map(({ ronda, posicion, a, b }) => [ronda, posicion, a, b])).toEqual([
      [1, 1, 1, 4],
      [1, 2, 2, 3],
      [2, 1, 1, 3],
      [2, 2, 4, 2],
      [3, 1, 1, 2],
      [3, 2, 3, 4],
    ]);
  });

  it.each([2, 3, 5, 6, 9, 10])(
    "con %i equipos cada par juega una vez y nadie juega dos veces por ronda",
    (teams) => {
      const matches = roundRobin(teams);
      const pairs = matches.map(({ a, b }) => `${Math.min(a, b)}-${Math.max(a, b)}`);
      expect(new Set(pairs).size).toBe(pairs.length);
      expect(pairs).toHaveLength((teams * (teams - 1)) / 2);

      const rounds = Map.groupBy(matches, ({ ronda }) => ronda);
      expect(rounds.size).toBe(teams % 2 === 0 ? teams - 1 : teams);
      for (const list of rounds.values()) {
        const seen = list.flatMap(({ a, b }) => [a, b]);
        expect(new Set(seen).size).toBe(seen.length);
      }
      expect(matches.every(({ grupo, ganador }) => grupo === 1 && ganador === null)).toBe(
        true,
      );
    },
  );
});

describe("startPayload de round robin", () => {
  it("un solo grupo, sin final propia", () => {
    expect(
      startPayload([30, 10, 20], { bestOf: 1, finalBestOf: 5, format: "round_robin" }),
    ).toMatchObject({
      mejor_de: 1,
      mejor_de_final: 1,
      grupos: 1,
      participantes: [
        { inscripcion_id: 30, semilla: 1, grupo: 1 },
        { inscripcion_id: 10, semilla: 2, grupo: 1 },
        { inscripcion_id: 20, semilla: 3, grupo: 1 },
      ],
    });
  });
});

describe("groupStage", () => {
  it("reparte en serpiente y arma el calendario de cada grupo, como la base", () => {
    const { groups, participants, matches } = groupStage(6, 3);
    expect(groups).toBe(2);
    expect(participants).toEqual([
      { semilla: 1, grupo: 1 },
      { semilla: 2, grupo: 2 },
      { semilla: 3, grupo: 2 },
      { semilla: 4, grupo: 1 },
      { semilla: 5, grupo: 1 },
      { semilla: 6, grupo: 2 },
    ]);
    expect(matches.map(({ grupo, ronda, a, b }) => [grupo, ronda, a, b])).toEqual([
      [1, 1, 4, 5],
      [1, 2, 1, 5],
      [1, 3, 1, 4],
      [2, 1, 3, 6],
      [2, 2, 2, 6],
      [2, 3, 2, 3],
    ]);
    expect(matches.map(({ clave }) => clave)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it.each([
    [8, 4, 2],
    [9, 4, 3],
    [16, 4, 4],
    [7, 3, 3],
  ])("%i equipos en grupos de %i forman %i grupos parejos", (teams, size, count) => {
    const { groups, participants } = groupStage(teams, size);
    expect(groups).toBe(count);
    const sizes = [...Map.groupBy(participants, ({ grupo }) => grupo).values()].map(
      (list) => list.length,
    );
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(size);
  });
});

describe("playoffSeeding", () => {
  it("primero todos los 1.º por grupo, luego los 2.º: 1.º A contra 2.º B", () => {
    expect(
      playoffSeeding([
        { registrationId: 10, group: 1, position: 1 },
        { registrationId: 20, group: 1, position: 2 },
        { registrationId: 30, group: 2, position: 2 },
        { registrationId: 40, group: 2, position: 1 },
      ]),
    ).toEqual([10, 40, 20, 30]);
  });
});

describe("doubleElimination", () => {
  it("con 4 equipos arma la llave de la base", () => {
    expect(
      doubleElimination(4).map(({ clave, llave, ronda, a, b, ganador, lado_ganador, perdedor, lado_perdedor }) => [
        clave, llave, ronda, a, b, ganador, lado_ganador, perdedor, lado_perdedor,
      ]),
    ).toEqual([
      [1, "principal", 1, 1, 4, 3, "a", 4, "a"],
      [2, "principal", 1, 2, 3, 3, "b", 4, "b"],
      [3, "principal", 2, null, null, 6, "a", 5, "b"],
      [4, "perdedores", 1, null, null, 5, "a", null, null],
      [5, "perdedores", 2, null, null, 6, "b", null, null],
      [6, "gran_final", 1, null, null, 7, "a", 7, "b"],
      [7, "gran_final", 2, null, null, null, null, null, null],
    ]);
  });

  it("sin reinicio, la gran final es un solo partido", () => {
    const matches = doubleElimination(4, { reset: false });
    expect(matches.filter(({ llave }) => llave === "gran_final")).toHaveLength(1);
    expect(matches.at(-1)).toMatchObject({ ganador: null, perdedor: null });
  });

  it.each([3, 5, 8, 11, 16, 32])(
    "con %i equipos: enlaces hacia adelante y cada lado recibe a uno",
    (teams) => {
      const matches = doubleElimination(teams);
      const byKey = new Map(matches.map((match) => [match.clave, match]));
      const fed = new Map<string, number>();
      for (const match of matches) {
        for (const [target, side] of [
          [match.ganador, match.lado_ganador],
          [match.perdedor, match.lado_perdedor],
        ] as const) {
          if (target === null) continue;
          expect(target).toBeGreaterThan(match.clave);
          expect(byKey.has(target)).toBe(true);
          const key = `${target}${side}`;
          fed.set(key, (fed.get(key) ?? 0) + 1);
        }
        for (const side of ["a", "b"] as const) {
          if (match[side] !== null) fed.set(`${match.clave}${side}`, (fed.get(`${match.clave}${side}`) ?? 0) + 1);
        }
      }
      expect([...fed.values()].every((count) => count === 1)).toBe(true);
      // Cada lado de cada partido, salvo los byes de la 1.ª ronda, recibe a alguien.
      const rounds = Math.log2(2 ** Math.ceil(Math.log2(teams)));
      const losers = matches.filter(({ llave }) => llave === "perdedores");
      expect(losers.length).toBe(2 ** rounds - 2);
      const seeds = matches.flatMap(({ a, b }) => [a, b]).filter((seed) => seed !== null);
      expect(seeds.toSorted((x, y) => x - y)).toEqual(
        Array.from({ length: teams }, (_, i) => i + 1),
      );
    },
  );
});

describe("swissFirstRound", () => {
  it("la mitad de arriba contra la de abajo; con impares descansa la última semilla", () => {
    expect(swissFirstRound(5)).toEqual([
      [1, 3],
      [2, 4],
      [5, null],
    ]);
    expect(swissFirstRound(4)).toEqual([
      [1, 3],
      [2, 4],
    ]);
  });
});

describe("swissPairing", () => {
  it("empareja por la tabla y descansa el peor que no ha descansado", () => {
    expect(
      swissPairing({ ranking: [1, 2, 5, 3, 4], played: [[1, 3], [2, 4]], byes: [5] }),
    ).toEqual([
      [1, 2],
      [5, 3],
      [4, null],
    ]);
  });

  it("evita revanchas aunque tenga que bajar en la tabla", () => {
    expect(
      swissPairing({ ranking: [1, 5, 2, 4, 3], played: [[1, 3], [2, 4], [1, 2], [5, 3]], byes: [5, 4] }),
    ).toEqual([
      // 1-5 dejaría a 2 contra 4, que ya jugaron.
      [1, 4],
      [5, 2],
      [3, null],
    ]);
  });

  it("si no hay emparejamiento sin revancha, lanza un error", () => {
    expect(() => swissPairing({ ranking: [1, 2], played: [[1, 2]], byes: [] })).toThrow();
  });
});

describe("playInSplit", () => {
  it.each([
    [5, 4, 3, [4, 5]],
    [6, 4, 2, [3, 4, 5, 6]],
    [12, 8, 4, [5, 6, 7, 8, 9, 10, 11, 12]],
  ])("con %i equipos la llave es de %i y entran directo %i", (teams, size, direct, playIn) => {
    expect(playInSplit(teams)).toEqual({ size, direct, playIn });
  });

  it("con una potencia de 2 no hacen falta", () => {
    expect(() => playInSplit(8)).toThrow();
  });
});

describe("startPayload de play-ins", () => {
  it("solo los que no caben, la mejor contra la peor y sin enlaces", () => {
    expect(
      startPayload([60, 50, 40, 30, 20, 10], { bestOf: 1, finalBestOf: 3, format: "play_ins" }),
    ).toEqual({
      mejor_de: 1,
      mejor_de_final: 1,
      participantes: [
        { inscripcion_id: 40, semilla: 1 },
        { inscripcion_id: 30, semilla: 2 },
        { inscripcion_id: 20, semilla: 3 },
        { inscripcion_id: 10, semilla: 4 },
      ],
      partidos: [
        { clave: 1, ronda: 1, posicion: 1, a: 1, b: 4, ganador: null, lado_ganador: null },
        { clave: 2, ronda: 1, posicion: 2, a: 2, b: 3, ganador: null, lado_ganador: null },
      ],
    });
  });
});
