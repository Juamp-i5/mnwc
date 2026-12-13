import { describe, expect, it } from "vitest";
import { availabilitySchema, eventEditSchema, eventSchema } from "@/lib/calendar/schemas";

const valid = {
  equipo_id: "7",
  titulo: "  Entrenamiento  ",
  inicio_en: "2026-12-10T02:00:00.000Z",
  duracion: "90",
  nota: "",
};

describe("eventSchema", () => {
  it("calcula el fin con la duración y limpia el texto", () => {
    const result = eventSchema.parse(valid);
    expect(result).toEqual({
      equipo_id: 7,
      titulo: "Entrenamiento",
      inicio_en: "2026-12-10T02:00:00.000Z",
      fin_en: "2026-12-10T03:30:00.000Z",
      nota: null,
    });
  });

  it.each([
    [{ titulo: " " }, "Escribe el título del evento."],
    [{ titulo: "x".repeat(81) }, "El título debe tener hasta 80 caracteres."],
    [{ inicio_en: "2026-12-10T02:00" }, "Escribe la fecha y hora de inicio."],
    [{ duracion: "45" }, "Elige una duración de la lista."],
    [{ duracion: "1440" }, "Elige una duración de la lista."],
    [{ nota: "x".repeat(501) }, "La nota debe tener hasta 500 caracteres."],
  ])("rechaza %o", (change, message) => {
    const result = eventSchema.safeParse({ ...valid, ...change });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(message);
  });
});

describe("eventEditSchema", () => {
  const edit = { ...valid, equipo_id: undefined, evento_id: "12" };

  it("pide el evento en vez del equipo y calcula el fin", () => {
    expect(eventEditSchema.parse(edit)).toEqual({
      evento_id: 12,
      titulo: "Entrenamiento",
      inicio_en: "2026-12-10T02:00:00.000Z",
      fin_en: "2026-12-10T03:30:00.000Z",
      nota: null,
    });
  });

  it.each([
    [{ evento_id: "abc" }],
    [{ titulo: "" }],
    [{ duracion: "45" }],
  ])("rechaza %o", (change) => {
    expect(eventEditSchema.safeParse({ ...edit, ...change }).success).toBe(false);
  });
});

describe("availabilitySchema", () => {
  const block = {
    inicio_en: "2026-12-10T00:00:00.000Z",
    duracion: "180",
    estado: "quizas",
    nota: " Depende de la escuela ",
  };

  it("calcula el fin y limpia la nota", () => {
    expect(availabilitySchema.parse(block)).toEqual({
      inicio_en: "2026-12-10T00:00:00.000Z",
      fin_en: "2026-12-10T03:00:00.000Z",
      estado: "quizas",
      nota: "Depende de la escuela",
    });
  });

  it.each([
    [{ estado: "tal vez" }, "Elige si estás disponible, quizás u ocupado."],
    [{ duracion: "30" }, "Elige una duración de la lista."],
    [{ nota: "x".repeat(201) }, "La nota debe tener hasta 200 caracteres."],
  ])("rechaza %o", (change, message) => {
    const result = availabilitySchema.safeParse({ ...block, ...change });
    expect(result.error?.issues[0].message).toBe(message);
  });
});
