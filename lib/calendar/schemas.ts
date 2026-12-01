import { z } from "zod";
import { EVENT_DURATIONS } from "@/lib/calendar/options";
import { idSchema } from "@/lib/teams/schemas";
import { localDateTime } from "@/lib/tournaments/schemas";

const MINUTE_MS = 60_000;

/** Del formulario a crear_evento_equipo: el fin sale del inicio y la duración. */
export const eventSchema = z
  .object({
    equipo_id: idSchema,
    titulo: z
      .string({ error: "Escribe el título del evento." })
      .trim()
      .min(1, "Escribe el título del evento.")
      .max(80, "El título debe tener hasta 80 caracteres."),
    inicio_en: localDateTime("Escribe la fecha y hora de inicio."),
    duracion: z
      .string({ error: "Elige una duración de la lista." })
      .refine((value) => Object.hasOwn(EVENT_DURATIONS, value), "Elige una duración de la lista."),
    nota: z
      .string()
      .trim()
      .max(500, "La nota debe tener hasta 500 caracteres.")
      .optional()
      .transform((value) => value || null),
  })
  .transform(({ duracion, ...event }) => ({
    ...event,
    fin_en: new Date(Date.parse(event.inicio_en) + Number(duracion) * MINUTE_MS).toISOString(),
  }));

export const eventIdSchema = z.object({ evento_id: idSchema });
