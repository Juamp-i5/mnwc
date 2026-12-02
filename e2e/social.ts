import { type Locator } from "@playwright/test";

/** Agrega una red desde «Agregar red» y devuelve su campo. */
export async function addSocial(section: Locator, label: string) {
  await section.getByLabel("Agregar red").selectOption({ label });
  await section.getByRole("button", { name: "Agregar", exact: true }).click();
  return section.getByLabel(label, { exact: true });
}
