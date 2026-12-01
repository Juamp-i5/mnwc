import { z } from "zod";
import { isServerCode, type ServerCode } from "@/lib/riot/servers";
import { SCRIM_FORMATS, type ScrimFormat } from "@/lib/scrims/status";
import { idSchema } from "@/lib/teams/schemas";
import { localDateTime, rank } from "@/lib/tournaments/schemas";

const scrimId = { scrim_id: idSchema };

/** Del formulario a los parámetros de publicar_scrim. */
export const publishSchema = z
  .object({
    equipo_id: z.coerce.number({ error: "Elige un equipo." }).int().positive(),
    inicio_en: localDateTime("Escribe la fecha y hora de inicio."),
    formato: z.enum(Object.keys(SCRIM_FORMATS) as ScrimFormat[], {
      error: "Elige un formato.",
    }),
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
  );

const server = z.custom<ServerCode>(isServerCode, "Elige un servidor de la lista.");

/** servidor: en cuál se juega, si la scrim se busca en varios. */
export const acceptSchema = z.object({
  ...scrimId,
  equipo_id: idSchema,
  servidor: z.preprocess((value) => value || undefined, server.optional()),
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
