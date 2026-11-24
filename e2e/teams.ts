import { type BrowserContext, type Page } from "@playwright/test";
import { expect, uniqueName } from "./fixtures";

export type Player = { page: Page; context: BrowserContext; username: string };

export async function createTeam(page: Page, name = uniqueName("Equipo ")) {
  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(name);
  await page.getByLabel("Rol de juego").selectOption("mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return { name, path: new URL(page.url()).pathname };
}

export function inviteSection(page: Page) {
  return page.getByRole("region", { name: "Invitar a un jugador" });
}

export async function invite(page: Page, username: string) {
  const section = inviteSection(page);
  await section.getByLabel("Nombre de usuario exacto").fill(username);
  await section.getByLabel("Tipo").selectOption("suplente");
  await section.getByLabel("Rol de juego").selectOption("top");
  await section.getByRole("button", { name: "Enviar invitación" }).click();
}
