// Entrar con un enlace al correo de la cuenta, el mismo de Google o Discord.
import { type FormState } from "@/lib/form-state";

const SENT =
  "Si hay una cuenta con ese correo, te enviamos un enlace para entrar. Ábrelo en este mismo navegador.";

/**
 * Lo que ve quien pidió el enlace. Un correo sin cuenta da el mismo mensaje
 * que uno con cuenta, para no revelar quién está registrado.
 */
export function emailLoginMessage(error: { status?: number; code?: string } | null): FormState {
  if (error?.status === 429) {
    return { error: "Ya pediste un enlace hace poco. Espera un minuto y vuelve a intentarlo." };
  }
  return { success: SENT };
}

const PROVIDERS: Record<string, "Google" | "Discord"> = { google: "Google", discord: "Discord" };

/** De qué proveedor viene el correo de la cuenta, o null si de ninguno. */
export function emailSource(
  email: string | undefined,
  identities: { provider: string; identity_data?: { email?: string } }[],
): "Google" | "Discord" | null {
  if (!email) return null;
  const match = identities.find(
    ({ provider, identity_data }) =>
      provider in PROVIDERS && identity_data?.email?.toLowerCase() === email.toLowerCase(),
  );
  return match ? PROVIDERS[match.provider] : null;
}
