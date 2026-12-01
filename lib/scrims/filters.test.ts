import { describe, expect, it } from "vitest";
import { matchesFilters, parseScrimFilters } from "@/lib/scrims/filters";

describe("parseScrimFilters", () => {
  it("lee rango, día y zona; ignora lo que no sirve", () => {
    expect(
      parseScrimFilters({
        rango_min: "10",
        rango_max: "14",
        fecha: "2026-12-05",
        zona: "America/Lima",
      }),
    ).toEqual({ minRankId: 10, maxRankId: 14, day: "2026-12-05", timeZone: "America/Lima" });
    expect(
      parseScrimFilters({ rango_min: "x", rango_max: "99", fecha: "mañana", zona: "Marte/Olympus" }),
    ).toEqual({ minRankId: null, maxRankId: null, day: null, timeZone: null });
  });
});

describe("matchesFilters", () => {
  const scrim = { startsAt: "2026-12-06T01:00:00Z" };
  const none = { minRankId: null, maxRankId: null, day: null, timeZone: null };

  it("sin filtros, todas", () => {
    expect(matchesFilters(scrim, null, none)).toBe(true);
  });

  it("por el rango promedio del anfitrión", () => {
    const filters = { ...none, minRankId: 10, maxRankId: 14 };
    expect(matchesFilters(scrim, 12, filters)).toBe(true);
    expect(matchesFilters(scrim, 15, filters)).toBe(false);
    expect(matchesFilters(scrim, 9, filters)).toBe(false);
    // Sin rango promedio no se sabe: con filtro de rango, no aparece.
    expect(matchesFilters(scrim, null, filters)).toBe(false);
  });

  it("por el día en la zona de quien busca", () => {
    // 01:00 UTC del 6 es el 5 en Ciudad de México y el 6 en Madrid.
    expect(
      matchesFilters(scrim, null, { ...none, day: "2026-12-05", timeZone: "America/Mexico_City" }),
    ).toBe(true);
    expect(
      matchesFilters(scrim, null, { ...none, day: "2026-12-05", timeZone: "Europe/Madrid" }),
    ).toBe(false);
  });
});
