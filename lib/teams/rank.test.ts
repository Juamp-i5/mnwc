import { describe, expect, it } from "vitest";
import { averageRankId, playerRankId } from "@/lib/teams/rank";

describe("playerRankId", () => {
  const accounts = [
    { server: "LAN", rankId: 13 },
    { server: "NA", rankId: 20 },
  ];

  it("usa la cuenta del servidor de la scrim", () => {
    expect(playerRankId(accounts, "LAN")).toBe(13);
  });

  it("sin servidor, o sin cuenta ahí, usa su mejor rango", () => {
    expect(playerRankId(accounts)).toBe(20);
    expect(playerRankId(accounts, "EUW")).toBe(20);
  });

  it("sin cuentas clasificadas no tiene rango", () => {
    expect(playerRankId([{ server: "LAN", rankId: null }])).toBeNull();
    expect(playerRankId([])).toBeNull();
  });
});

describe("averageRankId", () => {
  it("redondea el promedio e ignora a quien no tiene rango", () => {
    expect(averageRankId([13, 14, 15, null])).toBe(14);
    expect(averageRankId([13, 14])).toBe(14);
  });

  it("sin rangos no hay promedio", () => {
    expect(averageRankId([null, null])).toBeNull();
    expect(averageRankId([])).toBeNull();
  });
});
