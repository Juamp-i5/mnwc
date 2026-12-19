import { checkAccessibility } from "./accessibility";
import { expect, test, text, uniqueName } from "./fixtures";
import {
  expectUnread,
  notification,
  openNotifications,
  returnToTab,
} from "./notifications";
import { createTeam, invite, type Player } from "./teams";
import { chooseOption } from "./icon-select";

async function inviteToNewTeam(captain: Player, guest: Player) {
  const team = await createTeam(captain.page);
  await invite(captain.page, guest.username);
  await expect(text(captain.page, "Invitaste a")).toBeVisible();
  return team;
}

test("sin sesión lleva a entrar", async ({ page }) => {
  await page.goto("/notificaciones");
  await expect(page).toHaveURL("/auth/login?next=%2Fnotificaciones");
});

test("sin avisos lo dice", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await expectUnread(page, 0);
  await openNotifications(page);
  await expect(text(page, "No tienes notificaciones.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Marcar/ })).toHaveCount(0);
});

test("abrir un aviso lo marca y lleva a responder", async ({ newPlayer }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const { page } = guest;
  const team = await inviteToNewTeam(captain, guest);
  await expectUnread(captain.page, 0);

  await page.goto("/");
  await expectUnread(page, 1);
  await openNotifications(page);
  const item = notification(page, `Te invitaron al equipo ${team.name}.`);
  await expect(item).toContainText("Sin leer");
  await expect(item).toContainText("Pendiente de responder · hace");
  await item.getByRole("button").click();

  await expect(page).toHaveURL("/equipos");
  await expectUnread(page, 0);
  await page
    .getByRole("button", { name: `Aceptar la invitación de ${team.name}` })
    .click();
  await openNotifications(page);
  await expect(item).toContainText("Aceptada");
  await expect(item).not.toContainText("Sin leer");
});

test("responder o cancelar también lo marca", async ({ newPlayer }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const { page } = guest;
  const rejected = await inviteToNewTeam(captain, guest);
  const canceled = await inviteToNewTeam(captain, guest);

  await page.goto("/equipos");
  await expectUnread(page, 2);
  await page
    .getByRole("button", { name: `Rechazar la invitación de ${rejected.name}` })
    .click();
  await expectUnread(page, 1);

  await captain.page
    .getByRole("button", { name: `Cancelar la invitación a ${guest.username}` })
    .click();
  await expect(
    captain.page.getByRole("heading", { name: "Invitaciones pendientes" }),
  ).toBeHidden();
  await openNotifications(page);
  await expectUnread(page, 0);
  await expect(notification(page, rejected.name)).toContainText("Rechazada");
  await expect(notification(page, canceled.name)).toContainText("Cancelada");
  await expect(page.getByRole("button", { name: /Marcar/ })).toHaveCount(0);
});

test("marcar todas deja sin leer la que llegó después", async ({
  newPlayer,
}) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const { page } = guest;
  await inviteToNewTeam(captain, guest);
  await inviteToNewTeam(captain, guest);
  await page.goto("/notificaciones");
  await expectUnread(page, 2);

  const late = await inviteToNewTeam(captain, guest);
  await page.getByRole("button", { name: "Marcar todas como leídas" }).click();
  await expectUnread(page, 1);
  await expect(notification(page, late.name)).toContainText("Sin leer");

  await page.getByRole("button", { name: "Marcar todas como leídas" }).click();
  await expectUnread(page, 0);
  await expect(text(page, "Sin leer")).toHaveCount(0);
});

test("al volver a la pestaña llegan los nuevos sin perder lo escrito", async ({
  newPlayer,
}) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const { page } = guest;
  const name = uniqueName("Equipo ");
  await createTeam(captain.page, name);
  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(name);
  await chooseOption(page, "Rol de juego", "Mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  const error = text(page, "Ya existe un equipo con ese nombre.");
  await expect(error).toBeVisible();
  await page.getByLabel("Nombre del equipo").fill("Otro nombre");

  await inviteToNewTeam(captain, guest);
  await expectUnread(page, 0);
  await returnToTab(page);
  await expectUnread(page, 1);
  await expect(page.getByLabel("Nombre del equipo")).toHaveValue("Otro nombre");
  await expect(error).toBeVisible();
});

test("/notificaciones es accesible", async ({ newPlayer }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  await checkAccessibility(guest.page, "/notificaciones");
  await guest.page.setViewportSize({ width: 1280, height: 720 });

  await inviteToNewTeam(captain, guest);
  await checkAccessibility(guest.page, "/notificaciones");
});
