import { z } from "zod";
import { MINIMUM_AGE } from "@/lib/site-content";

const LENGTH_MESSAGE = "El nombre debe tener entre 3 y 30 caracteres.";
const FORMAT_MESSAGE =
  "Usa solo letras sin acentos, números, punto, guion y guion bajo.";

// Debe coincidir con perfiles_nombre_usuario_ck.
export const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,30}$/;

export const usernameSchema = z
  .string({ error: "Escribe un nombre de usuario." })
  .trim()
  .min(3, LENGTH_MESSAGE)
  .max(30, LENGTH_MESSAGE)
  .regex(/^[A-Za-z0-9_.-]+$/, FORMAT_MESSAGE);

/**
 * La casilla de alta: confirma la edad mínima y acepta los términos. Marcada
 * llega como "on"; sin marcar, no llega.
 */
export const minimumAgeSchema = z.literal("on", {
  error: `Confirma que tienes ${MINIMUM_AGE} años o más y aceptas los términos.`,
});

/** Traduce el código de Postgres sin mostrar detalles internos. */
export function profileErrorMessage(code: string | undefined): string {
  switch (code) {
    case "23505":
      return "Ese nombre ya está en uso.";
    case "23514":
      return FORMAT_MESSAGE;
    default:
      return "No se pudo guardar. Inténtalo de nuevo.";
  }
}
