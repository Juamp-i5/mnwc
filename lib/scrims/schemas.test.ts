import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptSchema,
  cancelScrimSchema,
  publishSchema,
  respondSchema,
} from "@/lib/scrims/schemas";

const form = {
  equipo_id: "7",
  inicio_en: "2026-12-06T02:00:00.000Z",
  formato: "BO3",
  rango_min_id: "",
  rango_max_id: "",
  servidores: [],
};

function parse(change: Record<string, unknown> = {}) {
  return publishSchema.safeParse({ ...form, ...change });
}

describe("publishSchema", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("convierte el formulario en los parámetros de publicar_scrim", () => {
    expect(
      parse({ rango_min_id: "10", rango_max_id: "14", servidores: ["NA", "EUW"] })
        .data,
    ).toEqual({
      equipo_id: 7,
      inicio_en: "2026-12-06T02:00:00.000Z",
      formato: "BO3",
      rango_min_id: 10,
      rango_max_id: 14,
      servidores: ["NA", "EUW"],
    });
    // Sin marcar ninguno, la base la busca en todos los del equipo.
    expect(parse().data).toMatchObject({
      rango_min_id: null,
      rango_max_id: null,
      servidores: [],
    });
  });

  it.each([
    [{ inicio_en: "2026-12-01T11:59:00.000Z" }, "La scrim debe empezar en el futuro."],
    // Sin zona no se sabe qué hora es.
    [{ inicio_en: "2026-12-05T20:00" }, "Escribe la fecha y hora de inicio."],
    [{ inicio_en: "" }, "Escribe la fecha y hora de inicio."],
    [{ formato: "BO2" }, "Elige un formato."],
    [
      { rango_min_id: "14", rango_max_id: "10" },
      "El rango mínimo no puede ser mayor que el máximo.",
    ],
    [{ equipo_id: "x" }, "Elige un equipo."],
    [{ servidores: ["NA", "XX"] }, "Elige servidores de la lista."],
  ])("rechaza %j", (change, message) => {
    expect(parse(change).error?.issues[0].message).toBe(message);
  });
});

describe("las acciones sobre una scrim", () => {
  it("acepta con un equipo y, si se busca en varios, en un servidor", () => {
    expect(acceptSchema.parse({ scrim_id: "3", equipo_id: "7" })).toEqual({
      scrim_id: 3,
      equipo_id: 7,
    });
    expect(
      acceptSchema.parse({ scrim_id: "3", equipo_id: "7", servidor: "NA" }),
    ).toEqual({ scrim_id: 3, equipo_id: 7, servidor: "NA" });
    expect(
      acceptSchema.safeParse({ scrim_id: "3", equipo_id: "7", servidor: "XX" })
        .success,
    ).toBe(false);
  });

  it.each([
    ["true", true],
    ["false", false],
  ])("responde %s", (value, expected) => {
    expect(respondSchema.parse({ scrim_id: "3", aceptar: value }).aceptar).toBe(
      expected,
    );
  });

  it("no acepta otra respuesta", () => {
    expect(respondSchema.safeParse({ scrim_id: "3", aceptar: "sí" }).success).toBe(
      false,
    );
  });

  it("cancela sin motivo o con uno", () => {
    expect(cancelScrimSchema.parse({ scrim_id: "3" }).motivo).toBeNull();
    expect(cancelScrimSchema.parse({ scrim_id: "3", motivo: "  " }).motivo).toBeNull();
    expect(cancelScrimSchema.parse({ scrim_id: "3", motivo: " Spam " }).motivo).toBe(
      "Spam",
    );
  });
});
