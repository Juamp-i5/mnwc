import { z } from "zod";
import { TICKET_TYPES, type TicketType } from "@/lib/support/options";
import { idSchema } from "@/lib/teams/schemas";

const text = z
  .string({ error: "Escribe tu mensaje." })
  .trim()
  .min(1, "Escribe tu mensaje.")
  .max(2000, "El mensaje debe tener hasta 2000 caracteres.");

const optional = z
  .string()
  .trim()
  .max(80)
  .optional()
  .transform((value) => value || null);

/** Del formulario a abrir_ticket; solo un reporte señala a alguien. */
export const openTicketSchema = z
  .object({
    tipo: z.enum(Object.keys(TICKET_TYPES) as [TicketType, ...TicketType[]], {
      error: "Elige si es reseña, sugerencia o reporte.",
    }),
    asunto: z
      .string({ error: "Escribe el asunto." })
      .trim()
      .min(3, "El asunto debe tener entre 3 y 120 caracteres.")
      .max(120, "El asunto debe tener entre 3 y 120 caracteres."),
    texto: text,
    jugador_reportado: optional,
    equipo_reportado: optional,
  })
  .transform((ticket) =>
    ticket.tipo === "reporte"
      ? ticket
      : { ...ticket, jugador_reportado: null, equipo_reportado: null },
  );

export const replySchema = z.object({ ticket_id: idSchema, texto: text });

export const ticketIdSchema = z.object({ ticket_id: idSchema });
