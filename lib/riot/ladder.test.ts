import { describe, expect, it } from "vitest";
import { canRefreshRank, kdaRatio, RANK_REFRESH_MINUTES, streakLabel, winRate } from "@/lib/riot/ladder";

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

describe("kdaRatio", () => {
  it("(asesinatos + asistencias) / muertes, con dos decimales", () => {
    expect(kdaRatio({ kills: 6.1, deaths: 4.2, assists: 7 })).toBe("3.12");
  });

  it("sin muertes es perfecto", () => {
    expect(kdaRatio({ kills: 3, deaths: 0, assists: 2 })).toBe("Perfecto");
  });
});

describe("streakLabel", () => {
  it("solo desde dos seguidas", () => {
    expect(streakLabel(3)).toBe("3 victorias seguidas");
    expect(streakLabel(-2)).toBe("2 derrotas seguidas");
    expect(streakLabel(1)).toBeNull();
    expect(streakLabel(-1)).toBeNull();
    expect(streakLabel(0)).toBeNull();
  });

  it("si abarca todas las partidas leídas, es un mínimo", () => {
    expect(streakLabel(5, 5)).toBe("5+ victorias seguidas");
    expect(streakLabel(-5, 5)).toBe("5+ derrotas seguidas");
    expect(streakLabel(4, 5)).toBe("4 victorias seguidas");
  });

  it("si leyó menos partidas que el tope, no hay más historial: la racha es exacta", () => {
    expect(streakLabel(3, 3)).toBe("3 victorias seguidas");
    expect(streakLabel(-2, 2)).toBe("2 derrotas seguidas");
    expect(streakLabel(10, 10)).toBe("10+ victorias seguidas");
  });
});
