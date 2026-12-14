import { randomUUID } from "node:crypto";
import {
  test as base,
  expect,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./supabase-env";
import { type Player } from "./teams";

type Fixtures = {
  /** Cuenta nueva con sesión y sin perfil. */
  newAccount: () => Promise<{ page: Page; context: BrowserContext; email: string }>;
  /** Cuenta nueva con perfil. */
  newPlayer: () => Promise<Player>;
};

/**
 * Texto visible en la página. Mientras React hace streaming, el contenido de
 * un Suspense llega en un <div hidden> antes de pasar a su lugar, y getByText
 * también encuentra esa copia: con el tema oscuro pasa lo bastante seguido
 * para romper el modo estricto.
 */
export function text(
  page: Page,
  value: string | RegExp,
  options?: { exact?: boolean },
) {
  return page.getByText(value, options).filter({ visible: true });
}

export function uniqueName(prefix: string) {
  return `${prefix}${randomUUID().slice(0, 8)}`;
}

/** Crea una cuenta en Supabase local y devuelve su correo y las cookies de su sesión. */
async function signIn() {
  const { url, publishableKey, secretKey } = getSupabaseEnv();
  const credentials = {
    email: `${randomUUID()}@prueba.test`,
    password: randomUUID(),
  };
  const admin = createClient(url, secretKey, {
    auth: { persistSession: false },
  });
  const created = await admin.auth.admin.createUser({
    ...credentials,
    email_confirm: true,
  });
  if (created.error) throw created.error;

  const cookies = new Map<string, string>();
  const client = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
      setAll: (list) =>
        list.forEach(({ name, value }) => cookies.set(name, value)),
    },
  });
  const session = await client.auth.signInWithPassword(credentials);
  if (session.error) throw session.error;
  return {
    email: credentials.email,
    cookies: [...cookies].map(([name, value]) => ({ name, value })),
  };
}

export const test = base.extend<Fixtures>({
  newAccount: async ({ browser, baseURL }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async () => {
      const { email, cookies } = await signIn();
      const context = await browser.newContext();
      contexts.push(context);
      await context.addCookies(
        cookies.map((cookie) => ({ ...cookie, url: baseURL })),
      );
      return { context, email, page: await context.newPage() };
    });
    await Promise.all(contexts.map((context) => context.close()));
  },

  newPlayer: async ({ newAccount }, provide) => {
    await provide(async () => {
      const { page, context, email } = await newAccount();
      const username = uniqueName("jug_");
      await page.goto("/perfil/crear");
      await page.getByLabel("Nombre de usuario").filter({ visible: true }).fill(username);
      await page.getByLabel(/Tengo 13 años o más/).filter({ visible: true }).check();
      await page.getByRole("button", { name: "Crear perfil" }).click();
      await expect(page).toHaveURL("/");
      return { page, context, username, email };
    });
  },
});

export { expect };
