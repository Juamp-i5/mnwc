import { type Locator } from "@playwright/test";

/**
 * Elige una opción de una lista «Agregar…» (MultiSelect). Basta con el
 * principio del texto: «NA» elige «NA · Norteamérica».
 */
export async function pick(section: Locator, legend: string, option: string) {
  const select = section.getByLabel(`Agregar a ${legend.toLowerCase()}`, { exact: true });
  // allTextContents no espera: primero, que la lista esté en la página.
  await select.waitFor();
  const labels = await select.locator("option").allTextContents();
  const label = labels.find((text) => text === option || text.startsWith(`${option} `));
  if (!label) throw new Error(`No está «${option}» en ${legend}: ${labels.join(", ")}`);
  await select.selectOption({ label });
}

/** Quita una opción elegida por el principio de su texto. */
export async function unpick(section: Locator, option: string) {
  await section.getByRole("button", { name: new RegExp(`^Quitar ${option}( |$)`) }).click();
}
