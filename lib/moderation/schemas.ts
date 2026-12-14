// Acciones de moderación de un admin. La base vuelve a comprobar que lo sea.
import { z } from "zod";

const INVALID = "Los datos no son válidos.";

const reason = z
  .string({ error: "Escribe el motivo." })
  .trim()
  .min(1, "Escribe el motivo.")
  .max(500, "El motivo debe tener hasta 500 caracteres.");

export const removePhotoSchema = z.object({
  perfil_id: z.uuid({ error: INVALID }),
  motivo: reason,
});

export const hideCommentSchema = z.object({
  resena_id: z.coerce.number({ error: INVALID }).int(INVALID).positive(INVALID),
  motivo: reason,
});
