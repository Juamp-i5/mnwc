import { describe, expect, it } from "vitest";
import { applicationSchema, duoAdSchema, isExpired } from "@/lib/duo/options";

describe("duoAdSchema", () => {
  const base = {
    cuenta_riot_id: "4",
    rol: "adc",
    roles_buscados: ["support"],
    microfono: null,
    nota: "",
  };

  it("lee el anuncio: sin la casilla, sin micrófono; nota vacía, nula", () => {
    expect(duoAdSchema.parse(base)).toEqual({
      cuenta_riot_id: 4,
      rol: "adc",
      roles_buscados: ["support"],
      microfono: false,
      nota: null,
    });
    expect(
      duoAdSchema.parse({ ...base, microfono: "on", nota: " Hola " }),
    ).toMatchObject({
      microfono: true,
      nota: "Hola",
    });
  });

  it.each([
    [{ roles_buscados: [] }, "Elige al menos un rol para tu duo."],
    [{ rol: "coach" }, "Elige roles de la lista."],
    [{ cuenta_riot_id: "" }, "Elige una de tus cuentas."],
    [{ nota: "a".repeat(501) }, "La nota debe tener hasta 500 caracteres."],
  ])("rechaza %o", (change, message) => {
    expect(
      duoAdSchema.safeParse({ ...base, ...change }).error?.issues[0].message,
    ).toBe(message);
  });
});

describe("applicationSchema", () => {
  it("convierte el id y deja la nota opcional", () => {
    expect(applicationSchema.parse({ anuncio_id: "9", nota: "" })).toEqual({
      anuncio_id: 9,
      nota: null,
    });
  });
});

describe("isExpired", () => {
  const now = new Date("2026-12-01T12:00:00Z");

  it("vence al llegar la fecha", () => {
    expect(isExpired("2026-12-01T12:00:01Z", now)).toBe(false);
    expect(isExpired("2026-12-01T12:00:00Z", now)).toBe(true);
  });
});
