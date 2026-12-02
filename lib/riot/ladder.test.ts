import { describe, expect, it } from "vitest";
import { canRefreshRank, RANK_REFRESH_MINUTES, winRate } from "@/lib/riot/ladder";

describe("canRefreshRank", () => {
  const now = new Date("2026-12-02T20:00:00Z");

  it("se puede si nunca se actualizó o ya pasaron los minutos de espera", () => {
    expect(canRefreshRank(null, now)).toBe(true);
    expect(canRefreshRank("2026-12-02T19:50:00Z", now)).toBe(true);
  });

  it("no antes, para cuidar el límite de la clave de Riot", () => {
    expect(RANK_REFRESH_MINUTES).toBe(10);
    expect(canRefreshRank("2026-12-02T19:51:00Z", now)).toBe(false);
  });
});

describe("winRate", () => {
  it("redondea el porcentaje de victorias", () => {
    expect(winRate(2, 1)).toBe(67);
    expect(winRate(10, 10)).toBe(50);
  });

  it("sin partidas o sin datos no hay porcentaje", () => {
    expect(winRate(0, 0)).toBeNull();
    expect(winRate(null, 3)).toBeNull();
  });
});
