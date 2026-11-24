import AxeBuilder from "@axe-core/playwright";
import { type Page } from "@playwright/test";
import { expect, test, uniqueName } from "./fixtures";

const PUBLIC_PATHS = ["/", "/auth/login", "/auth/error"];

async function checkPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Cargando…")).toHaveCount(0);

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)]),
      `${path} en ${colorScheme}`,
    ).toEqual([]);
  }

  await page.setViewportSize({ width: 320, height: 700 });
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow, `${path} se desborda a 320 px`).toBeLessThanOrEqual(0);
}

for (const path of PUBLIC_PATHS) {
  test(`${path} es accesible`, async ({ page }) => {
    await checkPage(page, path);
  });
}

test("/perfil/crear es accesible", async ({ newAccount }) => {
  const { page } = await newAccount();
  await checkPage(page, "/perfil/crear");
});

test("las páginas privadas son accesibles", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(uniqueName("Equipo "));
  await page.getByLabel("Rol de juego").selectOption("mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByText("Invitar a un jugador")).toBeVisible();
  const team = new URL(page.url()).pathname;

  for (const path of ["/perfil", "/equipos", "/equipos/crear", team]) {
    await checkPage(page, path);
    await page.setViewportSize({ width: 1280, height: 720 });
  }
});
