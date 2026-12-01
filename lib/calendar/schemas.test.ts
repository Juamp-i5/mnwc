import { describe, expect, it } from "vitest";
import { eventSchema } from "@/lib/calendar/schemas";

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
