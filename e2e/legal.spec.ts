import { privacy } from "../lib/site-content";
import { expect, test } from "./fixtures";

// Las políticas de Riot piden el aviso a la vista en el sitio.
for (const path of ["/", "/torneos", "/auth/login"]) {
  test(`${path} muestra el aviso legal de Riot`, async ({ page }) => {
    await page.goto(path);
    const footer = page.getByRole("contentinfo");
    await expect(footer).toContainText(
      "isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games",
    );
    await expect(footer).toContainText("no está respaldado por Riot Games");
  });
}

// Sin responsable definido (lib/site-content.ts) el aviso no se publica ni se
// enlaza; con él, se ve sin sesión desde el pie de página.
test("el aviso de privacidad se enlaza solo si está publicado", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("contentinfo").getByRole("link", { name: "Privacidad" });
  if (!privacy) {
    await expect(link).toHaveCount(0);
    const response = await page.goto("/privacidad");
    expect(response?.status()).toBe(404);
    return;
  }
  await link.click();
  await expect(page).toHaveURL("/privacidad");
  await expect(page.getByRole("heading", { level: 1, name: "Aviso de privacidad" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tus derechos" })).toBeVisible();
});
