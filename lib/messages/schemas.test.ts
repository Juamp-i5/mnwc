import { describe, expect, it } from "vitest";
import {
  directMessagesSchema,
  messageSchema,
  reportSchema,
  usernameTargetSchema,
} from "@/lib/messages/schemas";

describe("messageSchema", () => {
  it("limpia el texto", () => {
    expect(messageSchema.parse({ conversacion_id: "3", texto: "  Hola  " })).toEqual({
      conversacion_id: 3,
      texto: "Hola",
    });
  });

  it.each([
    [{ texto: "   " }, "Escribe tu mensaje."],
    [{ texto: "x".repeat(2001) }, "El mensaje debe tener hasta 2000 caracteres."],
  ])("rechaza %o", (change, message) => {
    const result = messageSchema.safeParse({ conversacion_id: "3", ...change });
    expect(result.error?.issues[0].message).toBe(message);
  });
});

describe("usernameTargetSchema", () => {
  it("acepta un nombre de usuario y rechaza lo vacío", () => {
    expect(usernameTargetSchema.parse({ nombre_usuario: " ana_lan " })).toEqual({
      nombre_usuario: "ana_lan",
    });
    expect(usernameTargetSchema.safeParse({ nombre_usuario: "" }).success).toBe(false);
  });
});

describe("directMessagesSchema", () => {
  it.each(["todos", "relacionados"])("acepta %s", (value) => {
    expect(directMessagesSchema.parse(value)).toBe(value);
  });

  it.each([null, "", "nadie"])("rechaza %j", (value) => {
    expect(directMessagesSchema.safeParse(value).error?.issues[0].message).toBe(
      "Elige quién te puede escribir.",
    );
  });
});

describe("reportSchema", () => {
  it("limpia el motivo", () => {
    expect(reportSchema.parse({ conversacion_id: "4", motivo: "  Me insulta  " })).toEqual({
      conversacion_id: 4,
      motivo: "Me insulta",
    });
  });

  it.each([
    ["   ", "Cuenta qué pasó."],
    ["x".repeat(2001), "El motivo debe tener hasta 2000 caracteres."],
  ])("rechaza %j", (motivo, message) => {
    expect(
      reportSchema.safeParse({ conversacion_id: "4", motivo }).error?.issues[0].message,
    ).toBe(message);
  });
});
