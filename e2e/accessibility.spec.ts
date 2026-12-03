import { checkAccessibility } from "./accessibility";
import { expect, test, uniqueName } from "./fixtures";

const PUBLIC_PATHS = ["/", "/torneos", "/auth/login", "/auth/error"];

for (const path of PUBLIC_PATHS) {
  test(`${path} es accesible`, async ({ page }) => {
    await checkAccessibility(page, path);
  });
}

test("/perfil/crear es accesible", async ({ newAccount }) => {
  const { page } = await newAccount();
  await checkAccessibility(page, "/perfil/crear");
});

test("las páginas privadas son accesibles", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(uniqueName("Equipo "));
  await page.getByLabel("Rol de juego").selectOption("mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByRole("link", { name: "Editar equipo" })).toBeVisible();
  const team = new URL(page.url()).pathname;

  for (const path of ["/perfil", "/equipos", "/equipos/crear", team, `${team}/editar`]) {
    await checkAccessibility(page, path);
    await page.setViewportSize({ width: 1280, height: 720 });
  }
});
