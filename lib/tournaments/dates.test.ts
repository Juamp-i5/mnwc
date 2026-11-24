import { describe, expect, it } from "vitest";
import {
  formatDateTime,
  parseLocalDateTime,
  toLocalDateTime,
} from "@/lib/tournaments/dates";

describe("parseLocalDateTime", () => {
  it.each([
    ["2026-12-05T18:00", "2026-12-06T00:00:00.000Z"],
    // Sin horario de verano: también UTC-6.
    ["2027-07-05T18:00", "2027-07-06T00:00:00.000Z"],
    ["2028-02-29T00:00", "2028-02-29T06:00:00.000Z"],
  ])("%s es hora del centro de México", (value, expected) => {
    expect(parseLocalDateTime(value)).toBe(expected);
  });

  it.each([
    "",
    "2026-12-05",
    "2026-12-05T18:00Z",
    "2026-12-05T18:00:00",
    "2026-02-31T10:00",
    "2026-13-01T10:00",
    "2026-12-05T25:00",
    "mañana",
  ])("rechaza %j", (value) => {
    expect(parseLocalDateTime(value)).toBeNull();
  });
});

describe("toLocalDateTime", () => {
  it.each(["2026-12-05T18:00", "2027-07-05T00:00", "2027-01-01T23:59"])(
    "%s va y vuelve igual",
    (value) => {
      expect(toLocalDateTime(parseLocalDateTime(value)!)).toBe(value);
    },
  );

  it("acepta el formato de la base", () => {
    expect(toLocalDateTime("2026-12-06T00:00:00+00:00")).toBe(
      "2026-12-05T18:00",
    );
  });
});

describe("formatDateTime", () => {
  it("muestra el día y la hora del centro de México", () => {
    const text = formatDateTime("2026-12-06T00:30:00+00:00");
    expect(text).toContain("5 de diciembre de 2026");
    expect(text).toContain("18:30");
  });

  // Si cambia el horario en México, esto falla y avisa.
  it.each(["2026-12-05T07:15", "2027-07-05T07:15"])(
    "muestra la misma hora que se capturó: %s",
    (value) => {
      expect(formatDateTime(parseLocalDateTime(value)!)).toContain("07:15");
    },
  );

  it("la medianoche es 00:00", () => {
    expect(formatDateTime("2026-12-06T06:00:00Z")).toContain("00:00");
  });
});
