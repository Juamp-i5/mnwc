import { z } from "zod";
import { isServerCode, type ServerCode } from "@/lib/riot/servers";
import { SCRIM_FORMATS, type ScrimFormat } from "@/lib/scrims/status";
import { idSchema } from "@/lib/teams/schemas";
import { localDateTime, rank } from "@/lib/tournaments/schemas";

const scrimId = { scrim_id: idSchema };

const MAX_SLOT_MS = 12 * 60 * 60 * 1000;
const RATING_MESSAGE = "Califica del 0 al 10.";

// Un campo vacío envía "": no se cambia.
const blank = (value: unknown) => (value === "" ? undefined : value);

const format = z.enum(Object.keys(SCRIM_FORMATS) as ScrimFormat[], {
  error: "Elige un formato.",
});

/** Fin de la franja: después del inicio y a 12 horas o menos. */
function checkSlot(
  { start, end }: { start?: string; end?: string },
  context: z.RefinementCtx,
) {
  if (!start || !end) return;
  const length = Date.parse(end) - Date.parse(start);
  if (length <= 0) {
    context.addIssue({
      code: "custom",
      message: "La franja termina después de empezar.",
      path: ["fin_en"],
    });
  } else if (length > MAX_SLOT_MS) {
    context.addIssue({
      code: "custom",
      message: "La franja dura 12 horas o menos.",
      path: ["fin_en"],
    });
  }
}

/** Del formulario a los parámetros de publicar_scrim. */
export const publishSchema = z
  .object({
    equipo_id: z.coerce.number({ error: "Elige un equipo." }).int().positive(),
    inicio_en: localDateTime("Escribe la fecha y hora de inicio."),
    // Opcional: "de 5 a 6 pm".
    fin_en: z.preprocess(blank, localDateTime("Escribe la hora de fin.").optional()),
    formato: format,
    rango_min_id: rank,
    rango_max_id: rank,
    // Sin marcar ninguno: todos los del equipo.
    servidores: z
      .array(z.custom<ServerCode>(isServerCode, "Elige servidores de la lista."))
      .default([]),
  })
  // La base lo vuelve a exigir con su propia hora.
  .refine(({ inicio_en }) => Date.parse(inicio_en) > Date.now(), {
    error: "La scrim debe empezar en el futuro.",
    path: ["inicio_en"],
  })
  .refine(
    // Los ids de rangos van de menor a mayor.
    ({ rango_min_id: min, rango_max_id: max }) => !min || !max || min <= max,
    {
      error: "El rango mínimo no puede ser mayor que el máximo.",
      path: ["rango_max_id"],
    },
  )
  .superRefine(({ inicio_en, fin_en }, context) =>
    checkSlot({ start: inicio_en, end: fin_en }, context),
  );

const server = z.custom<ServerCode>(isServerCode, "Elige un servidor de la lista.");

/**
 * servidor: en cuál se juega, si la scrim se busca en varios. inicio_en,
 * fin_en y formato son la contrapropuesta; vacíos, se acepta como está.
 */
export const acceptSchema = z
  .object({
    ...scrimId,
    equipo_id: idSchema,
    servidor: z.preprocess(blank, server.optional()),
    inicio_en: z.preprocess(
      blank,
      localDateTime("Escribe la fecha y hora que propones.").optional(),
    ),
    fin_en: z.preprocess(blank, localDateTime("Escribe la hora de fin.").optional()),
    formato: z.preprocess(blank, format.optional()),
  })
  .superRefine(({ inicio_en, fin_en }, context) =>
    checkSlot({ start: inicio_en, end: fin_en }, context),
  );

/** Después de jugarla, cada equipo califica al otro una vez. */
export const rateSchema = z.object({
  ...scrimId,
  equipo_id: idSchema,
  // Sin blank, "" se volvería 0: un campo vacío no es una calificación.
  puntaje: z.preprocess(
    blank,
    z.coerce
      .number({ error: RATING_MESSAGE })
      .int(RATING_MESSAGE)
      .min(0, RATING_MESSAGE)
      .max(10, RATING_MESSAGE),
  ),
  comentario: z
    .string()
    .trim()
    .max(500, "El comentario debe tener hasta 500 caracteres.")
    .optional()
    .transform((value) => value || null),
});

export const respondSchema = z.object({
  ...scrimId,
  aceptar: z.enum(["true", "false"]).transform((value) => value === "true"),
});

/** El motivo solo lo pide la base cuando cancela un admin. */
export const cancelScrimSchema = z.object({
  ...scrimId,
  motivo: z
    .string()
    .trim()
    .max(500, "El motivo debe tener hasta 500 caracteres.")
    .optional()
    .transform((value) => value || null),
});
