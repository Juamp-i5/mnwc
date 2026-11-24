import { describe, expect, it } from "vitest";
import {
  formatEntryFee,
  formatHundredths,
  formatPercent,
  formatPrizePool,
  formatRankRange,
} from "@/lib/tournaments/format";

// Intl separa con espacios que no se parten.
const plain = (text: string) => text.replace(/\s/g, " ");

describe("formatRankRange", () => {
  it.each([
    [null, null, "Sin límite"],
    ["Oro IV", null, "Oro IV o más"],
    [null, "Oro I", "Hasta Oro I"],
    ["Oro IV", "Oro I", "De Oro IV a Oro I"],
    ["Maestro", "Maestro", "Solo Maestro"],
  ])("%j y %j: %s", (min, max, expected) => {
    expect(formatRankRange(min, max)).toBe(expected);
  });
});

describe("dinero y porcentajes", () => {
  it("la cuota 0 es gratis", () => {
    expect(formatEntryFee(0)).toBe("Gratis");
    expect(plain(formatEntryFee(1050))).toBe("USD 10.50 por equipo");
  });

  it("muestra la bolsa según el tipo", () => {
    expect(formatPrizePool({ type: "fija", amount: 0 })).toBe("Sin bolsa");
    expect(plain(formatPrizePool({ type: "fija", amount: 123456 }))).toBe(
      "USD 1,234.56",
    );
    expect(plain(formatPrizePool({ type: "variable", share: 7050 }))).toBe(
      "70.5 % de las inscripciones",
    );
  });

  it.each([
    [10000, "100 %"],
    [3333, "33.33 %"],
  ])("%i puntos base son %s", (points, expected) => {
    expect(plain(formatPercent(points))).toBe(expected);
  });

  it.each([
    [0, "0.00"],
    [5, "0.05"],
    [1050, "10.50"],
    [10000000, "100000.00"],
  ])("%i centésimas se editan como %s", (value, expected) => {
    expect(formatHundredths(value)).toBe(expected);
  });
});
