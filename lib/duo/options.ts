import { z } from "zod";
import { idSchema } from "@/lib/teams/schemas";

/** Los de anuncios_duo_rol_ck. */
export const DUO_ROLES = {
  top: "Top",
  jungla: "Jungla",
  mid: "Mid",
  adc: "ADC",
  support: "Support",
  fill: "Fill",
} as const;

export type DuoRole = keyof typeof DUO_ROLES;

const role = z.enum(Object.keys(DUO_ROLES) as DuoRole[], {
  error: "Elige roles de la lista.",
});

const note = z
  .string()
  .trim()
  .max(500, "La nota debe tener hasta 500 caracteres.")
  .optional()
  .transform((value) => value || null);

/** Del formulario a publicar_anuncio_duo. Sin la casilla, sin micrófono. */
export const duoAdSchema = z.object({
  cuenta_riot_id: z.preprocess(
    (value) => value || undefined,
    z.coerce.number({ error: "Elige una de tus cuentas." }).int().positive(),
  ),
  rol: role,
  roles_buscados: z.array(role).min(1, "Elige al menos un rol para tu duo."),
  microfono: z.unknown().transform((value) => value === "on"),
  nota: note,
});

/** Del formulario a postular_duo. */
export const applicationSchema = z.object({
  anuncio_id: idSchema,
  nota: note,
});

/** Un anuncio vencido ya no se muestra ni recibe postulaciones. */
export function isExpired(expiresAt: string, now: Date) {
  return new Date(expiresAt).getTime() <= now.getTime();
}

/** "Top, Jungla": los roles en una línea. */
export function describeDuoRoles(roles: DuoRole[]): string {
  return roles.map((role) => DUO_ROLES[role]).join(", ");
}
