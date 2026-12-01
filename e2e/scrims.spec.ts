import { type Page } from "@playwright/test";
import { checkAccessibility } from "./accessibility";
import { expect, test } from "./fixtures";
import { expectUnread, notification, openNotifications } from "./notifications";
import { createTeam, type Player } from "./teams";
import { inDays } from "./tournaments";

/** Publica una scrim en dos días y devuelve su ruta. */
async function publishScrim(page: Page, team: string) {
  await page.goto("/scrims");
  await page.getByRole("link", { name: "Publicar scrim" }).click();
  await expect(page).toHaveURL("/scrims/crear");
  await page.getByLabel("Equipo", { exact: true }).selectOption({ label: team });
  await page.getByLabel("Fecha y hora de inicio").fill(inDays(2));
  await page.getByLabel("Formato").selectOption("BO5");
  await page.getByRole("button", { name: "Publicar scrim" }).click();
  await expect(page).toHaveURL(/\/scrims\/\d+$/);
  return new URL(page.url()).pathname;
}

async function confirmIn(page: Page, open: string | RegExp, submit: string) {
  await page.getByRole("button", { name: open, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: submit }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

function expectState(page: Page, state: string) {
  return expect(
    page.getByRole("main").getByText(state, { exact: true }),
  ).toBeVisible();
}

function contact(page: Page) {
  return page.getByRole("region", { name: "Contacto" });
}

async function captainWithTeam(newPlayer: () => Promise<Player>) {
  const player = await newPlayer();
  const team = await createTeam(player.page);
  return { ...player, team: team.name };
}

test("dos capitanes acuerdan una scrim y ven su contacto", async ({
  newPlayer,
  page: visitor,
}) => {
  const host = await captainWithTeam(newPlayer);
  const rival = await captainWithTeam(newPlayer);

  const path = await publishScrim(host.page, host.team);
  await expect(
    host.page.getByRole("heading", { level: 1, name: host.team }),
  ).toBeVisible();
  await expectState(host.page, "Disponible");
  await expect(host.page.getByRole("main")).toContainText("Mejor de 5");
  await expect(host.page.getByRole("button", { name: /^Aceptar/ })).toHaveCount(0);

  await visitor.goto("/scrims");
  await visitor.getByRole("link", { name: host.team }).click();
  await expect(visitor).toHaveURL(path);
  await expect(visitor.getByRole("main").getByRole("button")).toHaveCount(0);

  await rival.page.goto(path);
  await confirmIn(rival.page, `Aceptar la scrim con ${rival.team}`, "Aceptar scrim");
  await expectState(rival.page, "Esperando al anfitrión");
  await expect(
    rival.page.getByRole("heading", {
      level: 1,
      name: `${host.team} contra ${rival.team}`,
    }),
  ).toBeVisible();

  // Tomada, ya no es pública.
  await visitor.goto("/scrims");
  await expect(visitor.getByRole("link", { name: host.team })).toHaveCount(0);

  await host.page.goto("/");
  await expectUnread(host.page, 1);
  await openNotifications(host.page);
  await notification(host.page, "Aceptaron tu scrim").getByRole("button").click();
  await expect(host.page).toHaveURL(path);
  await expectState(host.page, "Te toca confirmar");
  await expect(contact(host.page)).toHaveCount(0);
  await confirmIn(host.page, "Confirmar", "Confirmar scrim");
  await expectState(host.page, "Confirmada");
  await expect(contact(host.page)).toContainText(rival.username);
  await expect(contact(host.page)).toContainText("No entró con Discord");

  await rival.page.goto("/");
  await expectUnread(rival.page, 1);
  await openNotifications(rival.page);
  await expect(notification(rival.page, `${host.team} confirmó la scrim`)).toBeVisible();
  await rival.page.goto(path);
  await expect(contact(rival.page)).toContainText(host.username);

  await confirmIn(rival.page, "Cancelar scrim", "Cancelar scrim");
  await expectState(rival.page, "Cancelada");
  await expect(contact(rival.page)).toHaveCount(0);

  await host.page.goto("/");
  await expectUnread(host.page, 1);
  await openNotifications(host.page);
  await expect(
    notification(host.page, `Se canceló la scrim de ${host.team}`),
  ).toBeVisible();
});

test("al rechazar, la scrim vuelve a estar disponible", async ({ newPlayer }) => {
  const host = await captainWithTeam(newPlayer);
  const rival = await captainWithTeam(newPlayer);
  const other = await captainWithTeam(newPlayer);
  const path = await publishScrim(host.page, host.team);

  await rival.page.goto(path);
  await confirmIn(rival.page, `Aceptar la scrim con ${rival.team}`, "Aceptar scrim");

  await host.page.goto(path);
  await confirmIn(host.page, "Rechazar", "Rechazar");
  await expectState(host.page, "Disponible");

  await rival.page.goto("/");
  await expectUnread(rival.page, 1);
  await openNotifications(rival.page);
  await expect(
    notification(rival.page, `${host.team} rechazó tu solicitud`),
  ).toBeVisible();

  await other.page.goto(path);
  await confirmIn(other.page, `Aceptar la scrim con ${other.team}`, "Aceptar scrim");
  await expectState(other.page, "Esperando al anfitrión");
});

test("las páginas de scrims son accesibles", async ({ newPlayer, page }) => {
  await checkAccessibility(page, "/scrims");

  const host = await captainWithTeam(newPlayer);
  const path = await publishScrim(host.page, host.team);
  for (const target of ["/scrims", "/scrims/crear", path]) {
    await checkAccessibility(host.page, target);
    await host.page.setViewportSize({ width: 1280, height: 720 });
  }

  // Que no se quede en la lista pública de las siguientes corridas.
  await host.page.goto(path);
  await confirmIn(host.page, "Cancelar scrim", "Cancelar scrim");
});

test("una scrim se busca en varios servidores y quien acepta elige uno", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const hostTeam = await createTeam(host.page);
  // El anfitrión juega en LAN y NA.
  const details = host.page.getByRole("region", { name: "Datos del equipo" });
  await details.getByRole("checkbox", { name: /^NA/ }).check();
  await details.getByRole("button", { name: "Guardar datos" }).click();
  await expect(details.getByText("Datos guardados.")).toBeVisible();

  await host.page.goto("/scrims/crear");
  await host.page.getByLabel("Equipo", { exact: true }).selectOption({ label: hostTeam.name });
  await host.page.getByLabel("Fecha y hora de inicio").fill(inDays(2));
  await host.page.getByRole("checkbox", { name: "LAN" }).check();
  await host.page.getByRole("checkbox", { name: "NA" }).check();
  await host.page.getByRole("button", { name: "Publicar scrim" }).click();
  await expect(host.page).toHaveURL(/\/scrims\/\d+$/);
  const path = new URL(host.page.url()).pathname;
  await expect(host.page.getByRole("main")).toContainText("Se busca enLAN / NA");

  // Aparece al filtrar por cualquiera de los dos.
  const available = host.page.getByRole("region", { name: "Disponibles" });
  await host.page.goto("/scrims?servidor=NA");
  await expect(available.getByRole("link", { name: hostTeam.name })).toBeVisible();
  await host.page.goto("/scrims?servidor=EUW");
  await expect(available.getByRole("link", { name: hostTeam.name })).toHaveCount(0);

  // Un equipo que solo juega en LAN la acepta en NA: se ponen de acuerdo.
  const rival = await captainWithTeam(newPlayer);
  await rival.page.goto(path);
  await rival.page.getByRole("button", { name: `Aceptar la scrim con ${rival.team}` }).click();
  const dialog = rival.page.getByRole("dialog");
  await dialog.getByLabel("¿En qué servidor la juegan?").selectOption("NA");
  await dialog.getByRole("button", { name: "Aceptar scrim" }).click();
  await expect(dialog).toBeHidden();
  await expect(rival.page.getByRole("main")).toContainText("ServidorNA");
});
