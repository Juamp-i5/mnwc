import { describe, expect, it } from "vitest";
import { openTicketSchema, replySchema } from "@/lib/support/schemas";

const ticket = {
  tipo: "reporte",
  asunto: "  Insultos en partida ",
  texto: " Nos insultó todo el partido. ",
  jugador_reportado: " lobo_rojo ",
  equipo_reportado: "",
};

describe("openTicketSchema", () => {
  it("limpia el texto y deja vacío lo que no se escribió", () => {
    expect(openTicketSchema.parse(ticket)).toEqual({
      tipo: "reporte",
      asunto: "Insultos en partida",
      texto: "Nos insultó todo el partido.",
      jugador_reportado: "lobo_rojo",
      equipo_reportado: null,
    });
  });

  it("en una reseña o sugerencia no se reporta a nadie", () => {
    expect(openTicketSchema.parse({ ...ticket, tipo: "sugerencia" })).toMatchObject({
      jugador_reportado: null,
      equipo_reportado: null,
    });
  });

  it.each([
    [{ tipo: "queja" }, "Elige si es reseña, sugerencia o reporte."],
    [{ asunto: "Ho" }, "El asunto debe tener entre 3 y 120 caracteres."],
    [{ texto: "  " }, "Escribe tu mensaje."],
    [{ texto: "x".repeat(2001) }, "El mensaje debe tener hasta 2000 caracteres."],
  ])("rechaza %o", (change, message) => {
    const result = openTicketSchema.safeParse({ ...ticket, ...change });
    expect(result.error?.issues[0].message).toBe(message);
  });
});

describe("replySchema", () => {
  it("pide el ticket y un mensaje", () => {
    expect(replySchema.parse({ ticket_id: "4", texto: " Gracias " })).toEqual({
      ticket_id: 4,
      texto: "Gracias",
    });
    expect(replySchema.safeParse({ ticket_id: "4", texto: "" }).success).toBe(false);
  });
});
