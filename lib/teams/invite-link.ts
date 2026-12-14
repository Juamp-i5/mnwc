// Si el enlace de invitación activo todavía sirve. Sin dependencias del servidor.
import { INVITE_LINK_MAX_ENTRIES } from "@/lib/teams/schemas";

/**
 * Por qué el enlace ya no sirve, o null si sirve. Igual que
 * privado.enlace_vigente y el límite de unirse_con_enlace.
 */
export function inviteLinkProblem(
  link: { expiresAt: string | null; entries: number },
  now: Date,
): string | null {
  if (link.expiresAt !== null && new Date(link.expiresAt) <= now) {
    return "Este enlace caducó. Crea uno nuevo para seguir invitando.";
  }
  if (link.entries >= INVITE_LINK_MAX_ENTRIES) {
    return `Este enlace ya se usó ${INVITE_LINK_MAX_ENTRIES} veces. Crea uno nuevo para seguir invitando.`;
  }
  return null;
}
