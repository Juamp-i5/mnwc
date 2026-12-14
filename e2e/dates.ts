import { type Locator, type Page } from "@playwright/test";

/*
  Los campos de fecha usan un calendario propio (components/ui/date-picker.tsx):
  se eligen como lo haría una persona, no con fill().
*/

type Scope = Page | Locator;

const pageOf = (scope: Scope): Page =>
  "page" in scope && typeof scope.page === "function" ? scope.page() : (scope as Page);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** El botón que abre el calendario del campo con esa etiqueta. */
export function dayButton(scope: Scope, label: string) {
  return scope.getByRole("button", { name: new RegExp(`^${escape(label)} `) });
}

/** Elige un día, "2026-12-15", en el calendario del campo con esa etiqueta. */
export async function pickDay(scope: Scope, label: string, day: string) {
  await dayButton(scope, label).click();
  const calendar = pageOf(scope).getByRole("dialog", { name: "Elegir día" });
  const [year, month] = day.split("-").map(Number);
  await calendar.getByLabel("Año", { exact: true }).selectOption(String(year));
  await calendar.getByLabel("Mes", { exact: true }).selectOption(String(month - 1));
  await calendar.locator(`[data-day="${day}"] button`).click();
  await calendar.waitFor({ state: "hidden" });
}

/** Elige día y hora, "2026-12-15T18:00", en un campo de fecha y hora. */
export async function pickDateTime(scope: Scope, label: string, value: string) {
  await pickDay(scope, label, value.slice(0, 10));
  await timeSelect(scope, label).selectOption(value.slice(11, 16));
}

/** La lista de horas del campo con esa etiqueta. */
export function timeSelect(scope: Scope, label: string) {
  return scope.getByRole("combobox", { name: `${label} hora`, exact: true });
}

const display = new Intl.DateTimeFormat("es-MX", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Como lo muestra el botón: "mar 15 dic 2026". */
export function shownDay(day: string) {
  const parts = display.formatToParts(new Date(`${day}T12:00:00Z`));
  const part = (type: Intl.DateTimeFormatPart["type"]) =>
    parts.find((p) => p.type === type)?.value.replace(/\./g, "") ?? "";
  return [part("weekday"), part("day"), part("month"), part("year")].join(" ");
}
