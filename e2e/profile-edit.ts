import type { Page } from "@playwright/test";

/** La barra que aparece al cambiar algo en Editar perfil. */
export function saveBar(page: Page) {
  return page.getByRole("region", { name: "Cambios sin guardar" });
}

export async function saveChanges(page: Page) {
  await saveBar(page).getByRole("button", { name: "Guardar cambios" }).click();
}

type ImageFile = { name: string; mimeType: string; buffer: Buffer };

/** Pica el lápiz de una imagen y elige el archivo, como lo haría el jugador. */
export async function chooseImage(page: Page, button: string, file: ImageFile) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button, exact: true }).click();
  await (await chooser).setFiles(file);
}
