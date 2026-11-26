import { type Page } from "@playwright/test";
import { runInDatabase } from "./database";
import { expect } from "./fixtures";

export type Team = { name: string; path: string };

export async function closeRegistration({ path }: { path: string }) {
  const slug = path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  await runInDatabase(
    `update public.torneos set inscripcion_cierra_en = now() - interval '1 minute'
     where slug = '${slug}'`,
  );
}

/** Abre el partido de esos dos equipos desde la llave. */
export async function openMatch(page: Page, tournamentPath: string, a: Team, b: Team) {
  await page.goto(tournamentPath);
  await page.getByRole("link", { name: `Ver partido: ${a.name} contra ${b.name}` }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: `${a.name} contra ${b.name}` }),
  ).toBeVisible();
}

export async function report(page: Page, winner: Team, score: string) {
  const form = page.getByRole("region", { name: "Reportar resultado" });
  await form.getByLabel("Ganador", { exact: true }).selectOption({ label: winner.name });
  await form.getByLabel("Marcador del ganador").selectOption(score);
  await form.getByRole("button", { name: "Enviar resultado" }).click();
}

export function expectMatchState(page: Page, state: string) {
  return expect(page.getByRole("main").getByText(state, { exact: true })).toBeVisible();
}
