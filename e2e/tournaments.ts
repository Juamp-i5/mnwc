import { type Page } from "@playwright/test";
import { runInDatabase } from "./database";
import { expect, test as base, uniqueName } from "./fixtures";
import { type Player } from "./teams";
import { pickDateTime } from "./dates";

type Fixtures = {
  /** Cuenta nueva de admin. Al terminar se cancelan sus torneos. */
  newAdmin: () => Promise<Player>;
};

export const test = base.extend<Fixtures>({
  newAdmin: async ({ newPlayer }, provide) => {
    const usernames: string[] = [];
    await provide(async () => {
      const admin = await newPlayer();
      expect(admin.username).toMatch(/^\w+$/);
      usernames.push(admin.username);
      await runInDatabase(
        `insert into privado.roles_plataforma (perfil_id, rol)
         select id, 'admin' from public.perfiles
         where nombre_usuario = '${admin.username}'`,
      );
      return admin;
    });
    for (const username of usernames) {
      await runInDatabase(
        `update public.torneos t set estado = 'cancelado'
         from public.perfiles p
         where p.id = t.creado_por and p.nombre_usuario = '${username}'`,
      );
    }
  },
});

const DAY_MS = 24 * 60 * 60 * 1000;

/** Día y hora, "2026-12-15T18:00", a esos días de hoy. */
export function inDays(days: number) {
  return `${new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10)}T18:00`;
}

export async function fillTournament(
  page: Page,
  name = uniqueName("Torneo "),
) {
  await page.getByLabel("Nombre").fill(name);
  await pickDateTime(page, "Abre la inscripción", inDays(-3));
  await pickDateTime(page, "Cierra la inscripción", inDays(3));
  await pickDateTime(page, "Empieza el torneo", inDays(4));
  return name;
}

/** Deja la página en el borrador creado. */
export async function createDraft(page: Page) {
  await page.goto("/torneos/crear");
  const name = await fillTournament(page);
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return { name, path: new URL(page.url()).pathname };
}

export async function publish(page: Page) {
  await page.getByRole("button", { name: "Publicar" }).click();
  await page
    .getByRole("dialog", { name: "¿Publicar el torneo?" })
    .getByRole("button", { name: "Publicar" })
    .click();
}

/** Estado del torneo en su página. */
export async function expectStatus(page: Page, status: string) {
  // Next conserva oculta la lista, que repite los estados.
  const heading = page.getByRole("heading", { level: 1 });
  await expect(
    page.getByRole("main").locator("div").filter({ has: heading }).locator("p"),
  ).toHaveText(status);
}

export function detail(page: Page, term: string) {
  return page
    .getByRole("region", { name: "Detalles" })
    .locator("div")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${term}$`) }) })
    .getByRole("definition");
}

export { expect };
