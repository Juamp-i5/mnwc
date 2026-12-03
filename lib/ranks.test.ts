import { describe, expect, it } from "vitest";
import { rankCrest } from "@/lib/ranks";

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
