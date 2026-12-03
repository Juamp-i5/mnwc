import { expect } from "@playwright/test";

// Mailpit de Supabase local: guarda los correos que manda Auth.
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

/** El enlace para entrar del último correo que le llegó a `email`. */
export async function loginLink(email: string): Promise<string> {
  let link = "";
  await expect
    .poll(
      async () => {
        const search = await fetch(
          `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
        );
        const { messages } = (await search.json()) as { messages: { ID: string }[] };
        if (messages.length === 0) return "";
        const message = await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`);
        const { Text } = (await message.json()) as { Text: string };
        link = Text.match(/https?:\/\/\S+\/auth\/v1\/verify\S+/)?.[0] ?? "";
        return link;
      },
      { message: `Esperando el correo de ${email}` },
    )
    .not.toBe("");
  // En texto plano, Mailpit escapa los & del enlace.
  return link.replaceAll("&amp;", "&");
}
