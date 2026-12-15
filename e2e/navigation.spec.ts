import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { createTeam } from "./teams";

test("en el celular, el menú principal abre las secciones y se cierra al navegar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const banner = page.getByRole("banner");
  const menu = banner.getByRole("button", { name: "Menú principal" });
  // Cerrado, las secciones no ocupan la pantalla.
  await expect(banner.getByRole("link", { name: "Torneos" })).toBeHidden();

  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await banner.getByRole("link", { name: "Scrims" }).focus();
  await page.keyboard.press("Escape");
  await expect(banner.getByRole("link", { name: "Torneos" })).toBeHidden();
  // Escape devuelve el foco al botón del menú.
  await expect(menu).toBeFocused();

  await menu.click();
  await banner.getByRole("link", { name: "Torneos" }).click();
  await expect(page).toHaveURL("/torneos");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(banner.getByRole("link", { name: "Scrims" })).toBeHidden();

  // Un enlace a la misma página también lo cierra.
  await menu.click();
  await banner.getByRole("link", { name: "Torneos" }).click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
});

test("en el escritorio, las secciones se ven sin menú", async ({ page }) => {
  await page.goto("/");
  const banner = page.getByRole("banner");
  await expect(banner.getByRole("button", { name: "Menú principal" })).toBeHidden();
  await expect(banner.getByRole("link", { name: "Torneos" })).toBeVisible();
  // El inicio es el logo; el tema, en el pie de página.
  await expect(banner.getByRole("link", { name: "Inicio" })).toHaveCount(0);
  await expect(banner.getByRole("button", { name: "Cambiar tema" })).toHaveCount(0);
  await expect(page.getByRole("contentinfo").getByRole("button", { name: "Cambiar tema" })).toBeVisible();
});

test("Ranking reúne el de equipos y el ladder de SoloQ", async ({ page }) => {
  await page.goto("/ranking");
  const ranking = page.getByRole("banner").getByRole("link", { name: "Ranking", exact: true });
  await expect(ranking).toHaveAttribute("aria-current", "page");
  await page.getByRole("navigation", { name: "Ranking" }).getByRole("link", { name: "SoloQ" }).click();
  await expect(page).toHaveURL("/soloq");
  await expect(page.getByRole("heading", { level: 1, name: "Ladder de SoloQ" })).toBeVisible();
  // En SoloQ sigue marcado Ranking.
  await expect(ranking).toHaveAttribute("aria-current", "page");
});

test("el menú de la cuenta solo lleva a lo que no está a la vista", async ({ newPlayer }) => {
  const { page, username } = await newPlayer();
  await page.goto("/");
  await page.getByRole("banner").getByRole("button", { name: /Menú de cuenta/ }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toContainText(username);
  // Mensajes y avisos tienen su ícono; Equipos, el menú; Soporte, el pie de página.
  await expect(menu.getByRole("menuitem")).toHaveText(["Mi perfil", "Calendario", "Salir"]);
});

test("en el inicio, quien no tiene equipo lo crea y quien tiene va a él", async ({
  newPlayer,
}) => {
  const { page } = await newPlayer();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Arma tu equipo o encuentra uno." })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Crear equipo" })).toBeVisible();

  const team = await createTeam(page);
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Ir a mi equipo" }).click();
  await expect(page).toHaveURL(team.path);
});

test("el menú del celular es accesible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("banner").getByRole("button", { name: "Menú principal" }).click();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const { violations } = await new AxeBuilder({ page }).include("header").analyze();
    expect(violations.map(({ id }) => id), colorScheme).toEqual([]);
  }
});
