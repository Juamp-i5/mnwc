import { describe, expect, it } from "vitest";
import { formatWinRate, parseRankingParams } from "@/lib/teams/ranking";

describe("parseRankingParams", () => {
  it("ordena por series ganadas si no se pide otra cosa", () => {
    expect(parseRankingParams({})).toEqual({ sort: "ganadas", query: "" });
  });

  it("acepta un orden conocido y la búsqueda sin espacios de más", () => {
    expect(
      parseRankingParams({ orden: "porcentaje", q: "  Lobos  " }),
    ).toEqual({ sort: "porcentaje", query: "Lobos" });
  });

  it("ignora un orden desconocido y toma el primero si se repite", () => {
    expect(parseRankingParams({ orden: ["toString", "podios"] })).toEqual({
      sort: "ganadas",
      query: "",
    });
    expect(parseRankingParams({ orden: ["podios", "x"] }).sort).toBe("podios");
  });

  it("recorta una búsqueda larga", () => {
    expect(parseRankingParams({ q: "a".repeat(100) }).query).toHaveLength(40);
  });
});

describe("formatWinRate", () => {
  it.each([
    [66.7, "66.7 %"],
    [100, "100 %"],
    [0, "0 %"],
    [null, "—"],
  ])("%s se muestra como %s", (value, text) => {
    expect(formatWinRate(value)).toBe(text);
  });
});
