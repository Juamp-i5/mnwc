import { randomUUID } from "node:crypto";
import { type BrowserContext, type Page } from "@playwright/test";
import { expect, uniqueName } from "./fixtures";
import { chooseOption } from "./icon-select";

/** Tres dígitos para un tag que no choque con el de otra prueba en paralelo. */
export function uniqueTag() {
  return randomUUID().replace(/\D/g, "").slice(0, 3).padStart(3, "7");
}

export type Player = { page: Page; context: BrowserContext; username: string; email: string };

export async function createTeam(page: Page, name = uniqueName("Equipo ")) {
  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(name);
  await chooseOption(page, "Rol de juego", "Mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return { name, path: new URL(page.url()).pathname };
}

/** Abre «Editar equipo» desde la página del equipo, si no está ya ahí. */
export async function openEdit(page: Page) {
  if (new URL(page.url()).pathname.endsWith("/editar")) return;
  await page.getByRole("link", { name: "Editar equipo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Editar / })).toBeVisible();
}

export function inviteSection(page: Page) {
  return page.getByRole("region", { name: "Invitar a un jugador" });
}

export async function invite(page: Page, username: string) {
  await openEdit(page);
  const section = inviteSection(page);
  await section.getByLabel("Nombre de usuario exacto").fill(username);
  await section.getByLabel("Tipo").selectOption("suplente");
  await chooseOption(section, "Rol de juego", "Top");
  await section.getByRole("button", { name: "Enviar invitación" }).click();
}
