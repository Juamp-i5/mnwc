import { z } from "zod";
import { AVAILABILITY_STATES, BLOCK_DURATIONS, EVENT_DURATIONS } from "@/lib/calendar/options";
import { idSchema } from "@/lib/teams/schemas";
import { localDateTime } from "@/lib/tournaments/schemas";

const MINUTE_MS = 60_000;
const DURATION_MESSAGE = "Elige una duración de la lista.";

/** Minutos de una lista fija; el fin sale del inicio más la duración. */
function duration(options: Record<number, string>) {
  return z
    .string({ error: DURATION_MESSAGE })
    .refine((value) => Object.hasOwn(options, value), DURATION_MESSAGE);
}

function endOf(start: string, minutes: string) {
  return new Date(Date.parse(start) + Number(minutes) * MINUTE_MS).toISOString();
}

function note(max: number) {
  return z
    .string()
    .trim()
    .max(max, `La nota debe tener hasta ${max} caracteres.`)
    .optional()
    .transform((value) => value || null);
}

const eventFields = {
  titulo: z
    .string({ error: "Escribe el título del evento." })
    .trim()
    .min(1, "Escribe el título del evento.")
    .max(80, "El título debe tener hasta 80 caracteres."),
  inicio_en: localDateTime("Escribe la fecha y hora de inicio."),
  duracion: duration(EVENT_DURATIONS),
  nota: note(500),
};

function withEnd<T extends { inicio_en: string; duracion: string }>({ duracion, ...event }: T) {
  return { ...event, fin_en: endOf(event.inicio_en, duracion) };
}

/** Del formulario a crear_evento_equipo. */
export const eventSchema = z
  .object({ equipo_id: idSchema, ...eventFields })
  .transform(withEnd);

/** Del formulario a editar_evento_equipo. */
export const eventEditSchema = z
  .object({ evento_id: idSchema, ...eventFields })
  .transform(withEnd);

export const eventIdSchema = z.object({ evento_id: idSchema });

/** Del formulario a marcar_disponibilidad. */
export const availabilitySchema = z
  .object({
    inicio_en: localDateTime("Escribe desde qué día y hora."),
    duracion: duration(BLOCK_DURATIONS),
    estado: z.enum(Object.keys(AVAILABILITY_STATES) as [string, ...string[]], {
      error: "Elige si estás disponible, quizás u ocupado.",
    }),
    nota: note(200),
  })
  .transform(({ duracion, ...block }) => ({ ...block, fin_en: endOf(block.inicio_en, duracion) }));

export const blockIdSchema = z.object({ bloque_id: idSchema });
