import { type Page } from "@playwright/test";
import { checkAccessibility } from "./accessibility";
import { runInDatabase } from "./database";
import { expect, test } from "./fixtures";
import { expectUnread, notification, openNotifications } from "./notifications";
import { createTeam, openEdit, type Player } from "./teams";
import { inDays } from "./tournaments";
import { pick } from "./pick";
import { dayButton, pickDateTime, pickDay } from "./dates";
import { saveBar, saveChanges } from "./profile-edit";

/** Publica una scrim en dos días y devuelve su ruta. */
async function publishScrim(page: Page, team: string) {
  await page.goto("/scrims");
  await page.getByRole("link", { name: "Publicar scrim" }).click();
  await expect(page).toHaveURL("/scrims/crear");
  await page.getByLabel("Equipo", { exact: true }).selectOption({ label: team });
  await pickDateTime(page, "Fecha y hora de inicio", inDays(2));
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

test("los filtros se aplican al cambiar, el día solo ya elegido", async ({ page }) => {
  await page.goto("/scrims");
  await expect(page.getByRole("button", { name: "Filtrar" })).toHaveCount(0);
  await page.getByLabel("Servidor").selectOption("NA");
  await expect(page).toHaveURL(/servidor=NA/);
  await expect(page.getByLabel("Servidor")).toBeFocused();

  // Con el teclado, elegir una liga filtra y el foco vuelve al campo.
  const rankFrom = page.getByLabel("Rango promedio: desde");
  await rankFrom.focus();
  await rankFrom.press("ArrowDown");
  await expect(page.getByRole("option", { name: "Hierro" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/rango_min=1(&|$)/);
  await expect(page.getByLabel("Rango promedio: desde")).toBeFocused();

  // Moverse por el calendario (otro mes) no filtra; elegir el día, sí.
  const url = page.url();
  await dayButton(page, "Día").click();
  const calendar = page.getByRole("dialog", { name: "Elegir día" });
  const month = calendar.getByLabel("Mes", { exact: true });
  await month.selectOption(String((Number(await month.inputValue()) + 1) % 12));
  await expect(calendar).toBeVisible();
  expect(page.url()).toBe(url);
  await page.keyboard.press("Escape");
  const day = inDays(3).slice(0, 10);
  await pickDay(page, "Día", day);
  await expect(page).toHaveURL(new RegExp(`fecha=${day}`));
  await expect(page).toHaveURL(/servidor=NA/);
  await expect(dayButton(page, "Día")).toBeFocused();
});

test("una scrim se busca en varios servidores y quien acepta elige uno", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const hostTeam = await createTeam(host.page);
  // El anfitrión juega en LAN y NA.
  await openEdit(host.page);
  const details = host.page.getByRole("region", { name: "Datos del equipo" });
  await pick(details, "Servidores", "NA");
  await saveChanges(host.page);
  await expect(saveBar(host.page).getByText("Cambios guardados.")).toBeVisible();

  await host.page.goto("/scrims/crear");
  await host.page.getByLabel("Equipo", { exact: true }).selectOption({ label: hostTeam.name });
  await pickDateTime(host.page, "Fecha y hora de inicio", inDays(2));
  await pick(host.page.locator("main"), "Servidores", "LAN");
  await pick(host.page.locator("main"), "Servidores", "NA");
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

test("contrapropuesta, confirmación y calificación entre equipos", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const hostTeam = await createTeam(host.page);
  const rival = await captainWithTeam(newPlayer);

  // Una franja de una hora, al mejor de 7.
  await host.page.goto("/scrims/crear");
  await host.page.getByLabel("Equipo", { exact: true }).selectOption({ label: hostTeam.name });
  await pickDateTime(host.page, "Fecha y hora de inicio", inDays(2));
  await pickDateTime(
    host.page,
    "Hasta (opcional, para una franja como de 5 a 6 pm)",
    inDays(2).replace("T18:00", "T19:00"),
  );
  await host.page.getByLabel("Formato").selectOption("BO7");
  await host.page.getByRole("button", { name: "Publicar scrim" }).click();
  await expect(host.page).toHaveURL(/\/scrims\/\d+$/);
  const path = new URL(host.page.url()).pathname;
  await expect(host.page.getByRole("main")).toContainText("18:00–19:00 GMT-6");

  // El rival propone 3 partidas.
  await rival.page.goto(path);
  await rival.page
    .getByRole("button", { name: `Aceptar la scrim con ${rival.team}` })
    .click();
  const dialog = rival.page.getByRole("dialog");
  await dialog.getByText("Proponer otro horario o formato").click();
  await dialog.getByLabel("Formato").selectOption("P3");
  await dialog.getByRole("button", { name: "Aceptar scrim" }).click();
  await expect(dialog).toBeHidden();

  await host.page.reload();
  const proposal = host.page.getByRole("region", { name: `Contrapropuesta de ${rival.team}` });
  await expect(proposal).toContainText("3 partidas");
  await host.page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await host.page.getByRole("dialog").getByRole("button", { name: "Confirmar scrim" }).click();
  await expect(host.page.getByRole("dialog")).toBeHidden();
  await expect(host.page.getByRole("main")).toContainText("Formato3 partidas");

  // Pasa a jugada (la tarea lo hace 3 horas después del inicio).
  const id = path.split("/").pop()!;
  expect(id).toMatch(/^\d+$/);
  await runInDatabase(`update public.scrims set estado = 'jugada' where id = ${id}`);

  await rival.page.goto(path);
  const rating = rival.page.getByRole("region", { name: "Calificaciones" });
  await rating.getByLabel(/^Calificación al otro equipo/).fill("9");
  await rating.getByLabel("Comentario (opcional)").fill("Puntuales y buen ambiente");
  await rating.getByRole("button", { name: "Enviar calificación" }).click();
  // Ya enviada, se ve en la lista y el formulario no vuelve a salir.
  await expect(rating).toContainText(`${rival.team} calificó con 9 de 10`);
  await expect(rating.getByRole("button", { name: "Enviar calificación" })).toHaveCount(0);

  await rival.page.goto(hostTeam.path);
  await rival.page
    .getByRole("navigation", { name: "Secciones del equipo" })
    .getByRole("link", { name: "Reputación" })
    .click();
  const reviews = rival.page.getByRole("region", { name: "Reputación" });
  await expect(reviews).toContainText("9.0 de 10, de 1 reseña.");
  await expect(reviews).toContainText("Puntuales y buen ambiente");
  await expect(reviews.getByRole("button", { name: /Ocultar el comentario/ })).toHaveCount(0);

  // Moderación: un admin oculta el comentario; el puntaje se queda.
  const admin = await newPlayer();
  await runInDatabase(
    `insert into privado.roles_plataforma (perfil_id, rol)
     select id, 'admin' from public.perfiles where nombre_usuario = '${admin.username}'`,
  );
  await admin.page.goto(`${hostTeam.path}?vista=reputacion`);
  const moderated = admin.page.getByRole("region", { name: "Reputación" });
  await moderated.getByRole("button", { name: `Ocultar el comentario de ${rival.team}` }).click();
  const hide = admin.page.getByRole("dialog", { name: "¿Ocultar el comentario?" });
  await hide.getByLabel("Motivo").fill("Prueba de moderación");
  await hide.getByRole("button", { name: "Ocultar" }).click();
  await expect(moderated).toContainText("Un admin ocultó el comentario.");
  await expect(moderated).not.toContainText("Puntuales y buen ambiente");
  await expect(moderated).toContainText("9.0 de 10, de 1 reseña.");
});
