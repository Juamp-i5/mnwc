import { describe, expect, it } from "vitest";
import { leagueOptions, rankCrest, rankOptions } from "@/lib/ranks";

describe("rankCrest", () => {
  it.each([
    ["Hierro IV", "/ranks/iron.svg"],
    ["Oro II", "/ranks/gold.svg"],
    ["Esmeralda I", "/ranks/emerald.svg"],
    ["Diamante III", "/ranks/diamond.svg"],
    ["Maestro", "/ranks/master.svg"],
    ["Gran Maestro", "/ranks/grandmaster.svg"],
    ["Challenger", "/ranks/challenger.svg"],
    ["Sin clasificar", "/ranks/unranked.svg"],
  ])("%s usa %s", (rank, crest) => {
    expect(rankCrest(rank)).toBe(crest);
  });

  it("no confunde Maestro con Gran Maestro", () => {
    expect(rankCrest("Gran Maestro")).not.toBe("/ranks/master.svg");
  });

  it("un texto que no es un rango no tiene logo", () => {
    expect(rankCrest("Cualquiera")).toBeNull();
  });
});

// Como en la tabla rangos: por id, de Hierro IV a Challenger.
const RANKS = [
  { id: 1, league: "Hierro" },
  { id: 2, league: "Hierro" },
  { id: 3, league: "Hierro" },
  { id: 4, league: "Hierro" },
  { id: 13, league: "Oro" },
  { id: 14, league: "Oro" },
  { id: 15, league: "Oro" },
  { id: 16, league: "Oro" },
  { id: 29, league: "Maestro" },
  { id: 31, league: "Challenger" },
];

describe("leagueOptions", () => {
  it("«desde» es la división más baja de cada liga", () => {
    expect(leagueOptions(RANKS, "min")).toEqual([
      { value: 1, league: "Hierro" },
      { value: 13, league: "Oro" },
      { value: 29, league: "Maestro" },
      { value: 31, league: "Challenger" },
    ]);
  });

  it("«hasta» es la división más alta de cada liga", () => {
    expect(leagueOptions(RANKS, "max")).toEqual([
      { value: 4, league: "Hierro" },
      { value: 16, league: "Oro" },
      { value: 29, league: "Maestro" },
      { value: 31, league: "Challenger" },
    ]);
  });
});

describe("rankOptions", () => {
  const named = RANKS.map((rank) => ({ ...rank, name: `${rank.league} ${rank.id}` }));
  const texts = (options: { text: string }[]) => options.map(({ text }) => text);

  it("sin nada guardado, solo las ligas", () => {
    expect(texts(rankOptions(named, "min", null))).toEqual(["Hierro", "Oro", "Maestro", "Challenger"]);
  });

  it("lo guardado en la orilla de su liga es la liga", () => {
    expect(rankOptions(named, "min", 13)).toHaveLength(4);
    expect(rankOptions(named, "max", 16)).toHaveLength(4);
  });

  it("lo guardado con otra división se queda tal cual, después de su liga", () => {
    expect(rankOptions(named, "min", 15)).toEqual([
      { value: 1, text: "Hierro", league: "Hierro" },
      { value: 13, text: "Oro", league: "Oro" },
      { value: 15, text: "Oro 15", league: "Oro" },
      { value: 29, text: "Maestro", league: "Maestro" },
      { value: 31, text: "Challenger", league: "Challenger" },
    ]);
  });

  it("un id que no existe no agrega nada", () => {
    expect(rankOptions(named, "max", 99)).toHaveLength(4);
  });
});
