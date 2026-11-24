import { type Page } from "@playwright/test";
import { expect } from "./fixtures";

/** La campana del encabezado con esa cantidad de avisos sin leer. */
export async function expectUnread(page: Page, count: number) {
  const name = count > 0 ? `Notificaciones, ${count} sin leer` : "Notificaciones";
  await expect(
    page.getByRole("banner").getByRole("link", { name, exact: true }),
  ).toBeVisible();
}

export async function openNotifications(page: Page) {
  await page
    .getByRole("banner")
    .getByRole("link", { name: /^Notificaciones/ })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Notificaciones" }),
  ).toBeVisible();
}

export function notification(page: Page, text: string | RegExp) {
  return page.getByRole("main").getByRole("listitem").filter({ hasText: text });
}

/** Como si volviera a la pestaña después de estar en otra. */
export async function returnToTab(page: Page) {
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
}
