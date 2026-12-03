import { describe, expect, it } from "vitest";
import {
  formatDateTime,
  formatCompactDate,
  formatCompactDateTime,
  formatCompactRange,
  formatShortDateTime,
  formatTime,
  isTimeZone,
  parseLocalDateTime,
  timeZoneLabel,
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

describe("con la zona horaria del dispositivo", () => {
  it.each([
    // Nueva York cambia de horario: -5 en diciembre, -4 en julio.
    ["2026-12-05T18:00", "America/New_York", "2026-12-05T23:00:00.000Z"],
    ["2027-07-05T18:00", "America/New_York", "2027-07-05T22:00:00.000Z"],
    ["2026-12-05T18:00", "Europe/Madrid", "2026-12-05T17:00:00.000Z"],
    ["2026-12-05T18:00", "Asia/Tokyo", "2026-12-05T09:00:00.000Z"],
    ["2026-12-05T18:00", "America/Sao_Paulo", "2026-12-05T21:00:00.000Z"],
  ])("%s en %s es %s", (value, zone, expected) => {
    expect(parseLocalDateTime(value, zone)).toBe(expected);
    expect(toLocalDateTime(expected, zone)).toBe(value);
  });

  it("una hora que no existe por el cambio de horario se rechaza", () => {
    // En Nueva York, el 8 de marzo de 2026 se salta de 2:00 a 3:00.
    expect(parseLocalDateTime("2026-03-08T02:30", "America/New_York")).toBeNull();
  });

  it("muestra la hora y la zona de quien mira", () => {
    const iso = "2026-12-06T00:30:00Z";
    expect(formatDateTime(iso, "Asia/Tokyo")).toContain("09:30");
    expect(formatDateTime(iso, "America/Lima")).toContain("19:30");
    expect(timeZoneLabel(iso, "America/Lima")).toBe("GMT-5");
    expect(timeZoneLabel(iso, "Asia/Kolkata")).toBe("GMT+5:30");
    expect(timeZoneLabel(iso, "UTC")).toBe("GMT+0");
  });

  it("una zona que no existe no es válida", () => {
    expect(isTimeZone("America/Mexico_City")).toBe(true);
    expect(isTimeZone("Marte/Olympus")).toBe(false);
    expect(isTimeZone("")).toBe(false);
  });
});

describe("formatTime", () => {
  it("solo la hora, en la zona de quien mira", () => {
    expect(formatTime("2026-12-06T01:00:00Z")).toBe("19:00");
    expect(formatTime("2026-12-06T01:00:00Z", "Asia/Tokyo")).toBe("10:00");
  });
});

describe("formatShortDateTime", () => {
  it("escribe día de la semana, día, mes y hora en la zona dada", () => {
    expect(formatShortDateTime("2026-12-13T00:30:00Z", "America/Mexico_City")).toBe(
      "sáb 12 dic · 18:30",
    );
    expect(formatShortDateTime("2026-12-13T00:30:00Z", "America/Bogota")).toBe(
      "sáb 12 dic · 19:30",
    );
  });
});

describe("formatos compactos", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const zone = "America/Mexico_City";

  it("día y mes, con el año solo si no es el de hoy", () => {
    expect(formatCompactDate("2026-12-14T00:00:00Z", zone, now)).toBe("13 dic");
    expect(formatCompactDate("2027-01-20T18:00:00Z", zone, now)).toBe("20 ene 2027");
  });

  it("fecha, hora y zona: 13 dic · 18:00 GMT-6", () => {
    expect(formatCompactDateTime("2026-12-14T00:00:00Z", zone, now)).toBe("13 dic · 18:00 GMT-6");
    expect(formatCompactDateTime("2026-12-14T00:00:00Z", "America/Bogota", now)).toBe(
      "13 dic · 19:00 GMT-5",
    );
  });

  it("una franja: 13 dic · 18:00–19:00 GMT-6", () => {
    expect(
      formatCompactRange("2026-12-14T00:00:00Z", "2026-12-14T01:00:00Z", zone, now),
    ).toBe("13 dic · 18:00–19:00 GMT-6");
    expect(formatCompactRange("2026-12-14T00:00:00Z", null, zone, now)).toBe(
      "13 dic · 18:00 GMT-6",
    );
  });
});
