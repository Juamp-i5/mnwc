import { type Page } from "@playwright/test";
import { checkAccessibility } from "./accessibility";
import { queryDatabase } from "./database";
import { expect, test } from "./fixtures";
import { createTeam } from "./teams";

async function deleteAccount(page: Page, confirmation: string) {
  await page.goto("/perfil");
  await page.getByRole("button", { name: "Eliminar cuenta" }).click();
  const dialog = page.getByRole("dialog", { name: "¿Eliminar tu cuenta?" });
  await dialog.getByLabel("Escribe tu nombre de usuario para confirmar").fill(confirmation);
  await dialog.getByRole("button", { name: "Eliminar mi cuenta" }).click();
  return dialog;
}

test("un jugador elimina su cuenta y su perfil queda anónimo", async ({ newPlayer }) => {
  const { page, username } = await newPlayer();
  await checkAccessibility(page, "/perfil");
  await page.setViewportSize({ width: 1280, height: 720 });

  const dialog = await deleteAccount(page, "otro_nombre");
  await expect(dialog.getByText("Escribe tu nombre de usuario exacto para confirmar.")).toBeVisible();
  await dialog.getByLabel("Escribe tu nombre de usuario para confirmar").fill(username);
  await dialog.getByRole("button", { name: "Eliminar mi cuenta" }).click();
  await expect(page).toHaveURL("/auth/error?motivo=cuenta_eliminada");
  await expect(page.getByText("Esta cuenta fue eliminada.")).toBeVisible();

  // La sesión ya no existe y el nombre quedó libre.
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/auth\/login/);
  expect(username).toMatch(/^\w+$/);
  expect(
    await queryDatabase(
      `select count(*) from public.perfiles where nombre_usuario = '${username}'`,
    ),
  ).toBe("0");
});

test("un capitán no elimina su cuenta sin soltar su equipo", async ({ newPlayer }) => {
  const { page, username } = await newPlayer();
  await createTeam(page);
  const dialog = await deleteAccount(page, username);
  await expect(
    dialog.getByText("Transfiere la capitanía o disuelve tus equipos antes."),
  ).toBeVisible();
  await page.goto("/perfil");
  await expect(page.getByRole("heading", { level: 1, name: "Mi perfil" })).toBeVisible();
});
