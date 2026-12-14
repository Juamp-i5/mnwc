// El correo de la cuenta es el de Google o Discord con que entró.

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
