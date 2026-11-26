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
