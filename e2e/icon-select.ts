import { type Locator, type Page } from "@playwright/test";

type Scope = Page | Locator;

/** El select con íconos ya listo (antes de cargar es un <select> normal). */
export function iconSelect(scope: Scope, label: string) {
  return scope
    .getByRole("combobox", { name: label })
    .and(scope.locator('[aria-haspopup="listbox"]'));
}

/** Abre el select con íconos y elige la opción con ese texto. */
export async function chooseOption(scope: Scope, label: string, option: string) {
  const trigger = iconSelect(scope, label);
  await trigger.click();
  // La suya: la de otro select puede seguir cerrándose.
  const list = scope.locator(`[id="${await trigger.getAttribute("aria-controls")}"]`);
  await list.getByRole("option", { name: option, exact: true }).click();
}
