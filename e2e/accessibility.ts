import AxeBuilder from "@axe-core/playwright";
import { type Page } from "@playwright/test";
import { expect, text } from "./fixtures";

export async function checkAccessibility(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(text(page, "Cargando…")).toHaveCount(0);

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
