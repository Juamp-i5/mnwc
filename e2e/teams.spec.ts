import { type Page } from "@playwright/test";
import { expect, test, uniqueName } from "./fixtures";

const INVITED = "Te invitaron a un equipo";
const NOTICE = "1 invitación pendiente";

async function createTeam(page: Page, name = uniqueName("Equipo ")) {
  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(name);
  await page.getByLabel("Rol de juego").selectOption("mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return { name, path: new URL(page.url()).pathname };
}

async function invite(page: Page, username: string) {
  await page.getByLabel("Nombre de usuario exacto").fill(username);
  await page.getByLabel("Tipo").selectOption("suplente");
  await page.getByLabel("Rol de juego").selectOption("top");
  await page.getByRole("button", { name: "Enviar invitación" }).click();
}

test("invitar, avisar y aceptar", async ({ newPlayer, page: visitor }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const team = await createTeam(captain.page);

  await guest.page.goto("/");
  await expect(guest.page.getByRole("banner")).not.toContainText("pendiente");

  await invite(captain.page, guest.username.toUpperCase());
  await expect(
    captain.page.getByText(`Invitaste a ${guest.username}.`),
  ).toBeVisible();
  await expect(
    captain.page.getByRole("heading", { name: "Invitaciones pendientes" }),
  ).toBeVisible();

  await guest.page.goto("/");
  await expect(guest.page.getByRole("banner")).toContainText(NOTICE);
  await guest.page.getByRole("link", { name: "Equipos" }).click();
  await expect(guest.page.getByText(INVITED)).toBeVisible();
  await guest.page
    .getByRole("button", { name: `Aceptar la invitación de ${team.name}` })
    .click();
  await expect(guest.page.getByText(INVITED)).toBeHidden();
  await expect(guest.page.getByRole("banner")).not.toContainText("pendiente");

  // La página del equipo es pública y no muestra herramientas del capitán.
  await visitor.goto(team.path);
  await expect(visitor.getByRole("main")).toContainText(guest.username);
  await expect(visitor.getByRole("main")).toContainText("Suplente · Top");
  await expect(visitor.getByText("Invitar a un jugador")).toBeHidden();
});

test("rechazar no agrega al equipo", async ({ newPlayer }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const team = await createTeam(captain.page);
  await invite(captain.page, guest.username);
  await expect(captain.page.getByText("Invitaste a")).toBeVisible();

  await guest.page.goto("/equipos");
  await guest.page
    .getByRole("button", { name: `Rechazar la invitación de ${team.name}` })
    .click();
  await expect(guest.page.getByText(INVITED)).toBeHidden();

  await captain.page.reload();
  await expect(captain.page.getByRole("main")).toContainText(captain.username);
  await expect(captain.page.getByRole("main")).not.toContainText(
    guest.username,
  );
});

test("cancelar quita el aviso", async ({ newPlayer }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  await createTeam(captain.page);
  await invite(captain.page, guest.username);

  await captain.page
    .getByRole("button", { name: `Cancelar la invitación a ${guest.username}` })
    .click();
  await expect(
    captain.page.getByRole("heading", { name: "Invitaciones pendientes" }),
  ).toBeHidden();

  await guest.page.goto("/");
  await expect(guest.page.getByRole("banner")).toContainText(guest.username);
  await expect(guest.page.getByRole("banner")).not.toContainText("pendiente");
});

test("un error conserva lo escrito y el foco", async ({ newPlayer }) => {
  const { page, username } = await newPlayer();
  await createTeam(page);
  const field = page.getByLabel("Nombre de usuario exacto");

  // El guion bajo no es comodín: jugX no debe encontrar a jug_.
  const wildcard = username.replace(/.$/, "_");
  await field.fill(wildcard);
  await page.getByLabel("Tipo").selectOption("staff");
  await field.press("Enter");
  await expect(
    page.getByText("No existe un jugador con ese nombre."),
  ).toBeVisible();
  await expect(field).toHaveValue(wildcard);
  await expect(field).toBeFocused();
  await expect(page.getByLabel("Tipo")).toHaveValue("staff");

  await field.fill(username);
  await field.press("Enter");
  await expect(page.getByText("El jugador ya está en el equipo.")).toBeVisible();
});

test("un titular necesita rol de juego", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(uniqueName("Equipo "));
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByRole("main")).toContainText("Elige un rol de juego.");
});

test("el nombre de equipo no se repite y el slug sí se resuelve", async ({
  newPlayer,
}) => {
  const { page } = await newPlayer();
  const { name, path } = await createTeam(page);

  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(name.toUpperCase());
  await page.getByLabel("Rol de juego").selectOption("mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(
    page.getByText("Ya existe un equipo con ese nombre."),
  ).toBeVisible();

  const similar = await createTeam(page, name.replace("Equipo", "Équipo"));
  expect(similar.path).toMatch(new RegExp(`^${path}-[0-9a-f]{4}$`));
});

test("quien no es capitán no invita aunque tenga el formulario", async ({
  newPlayer,
}) => {
  const captain = await newPlayer();
  const other = await newPlayer();
  const team = await createTeam(captain.page);

  await other.page.goto(team.path);
  await expect(other.page.getByRole("main")).toContainText(captain.username);
  await expect(other.page.getByText("Invitar a un jugador")).toBeHidden();

  // El formulario del capitán, enviado con la sesión de otra persona.
  await captain.context.clearCookies();
  await captain.context.addCookies(await other.context.cookies());
  await invite(captain.page, other.username);
  await expect(
    captain.page.getByText("No tienes permiso para hacer esto."),
  ).toBeVisible();
});

test("un nombre con HTML se muestra como texto", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await createTeam(page, `<img src=x> ${uniqueName("")}`);
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
});
