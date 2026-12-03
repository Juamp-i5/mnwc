import { checkAccessibility } from "./accessibility";
import { expectUnread, notification, openNotifications } from "./notifications";
import {
  addMember,
  createFullTeam,
  fillCapacity,
  item,
  linkRiotAccount,
  openRegistration,
  register,
  registerDirectly,
  registeredTeams,
} from "./registrations";
import { createTeam, type Player } from "./teams";
import {
  createDraft,
  expect,
  expectStatus,
  fillTournament,
  publish,
  test,
} from "./tournaments";
import { text } from "./fixtures";

async function publishTournament(admin: Player) {
  const tournament = await createDraft(admin.page);
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");
  return tournament;
}

test("el capitán revisa e inscribe a su equipo", async ({
  newAdmin,
  newPlayer,
  page: visitor,
}) => {
  const tournament = await publishTournament(await newAdmin());
  const captain = await newPlayer();
  const { page } = captain;
  const team = await createFullTeam(captain);
  const outsider = await newPlayer();
  await addMember(team, outsider.username, "suplente");

  await page.goto(tournament.path);
  await expect(registeredTeams(page)).toContainText("No hay equipos inscritos.");
  await page.getByRole("link", { name: "Inscribir equipo" }).click();
  await expect(item(page, captain.username)).toContainText(
    /Titular · Mid · Oro IV \(al 1 nov( 2026)?\)\s*Entra\./,
  );
  await expect(item(page, outsider.username)).toContainText(
    "No entra: no tiene cuenta de Riot vinculada en el servidor del torneo.",
  );
  await register(page, team);

  await expect(page).toHaveURL(tournament.path);
  const section = registeredTeams(page);
  await expect(section.getByRole("heading")).toHaveText(
    "Equipos inscritos (1 de 16)",
  );
  await section.getByText(`Jugadores de ${team.name}`).click();
  await expect(section.getByText(captain.username)).toBeVisible();
  await expect(section.getByText(outsider.username)).toHaveCount(0);
  await expect(section.getByRole("button")).toHaveCount(0);
  await expectUnread(page, 0);

  await visitor.goto("/torneos");
  await expect(item(visitor, tournament.name)).toContainText("1 de 16 equipos");
  await visitor.goto(tournament.path);
  await expect(
    registeredTeams(visitor).getByRole("link", { name: team.name }),
  ).toBeVisible();

  await outsider.page.goto("/");
  await expectUnread(outsider.page, 0);
});

test("se avisa a los jugadores inscritos", async ({ newAdmin, newPlayer }) => {
  const tournament = await publishTournament(await newAdmin());
  const team = await createFullTeam(await newPlayer());
  const substitute = await newPlayer();
  await linkRiotAccount(substitute.username);
  await addMember(team, substitute.username, "suplente");
  await registerDirectly(team, tournament);

  await substitute.page.goto("/");
  await expectUnread(substitute.page, 1);
  await openNotifications(substitute.page);
  const notice = notification(
    substitute.page,
    `${team.name} te inscribió en el torneo ${tournament.name}.`,
  );
  await expect(notice).toContainText("Inscripción confirmada");
  await notice.getByRole("button").click();
  await expect(substitute.page).toHaveURL(tournament.path);
  await expectUnread(substitute.page, 0);
});

test("inscrito, ni se repite ni se disuelve ni se desvincula la cuenta", async ({
  newAdmin,
  newPlayer,
}) => {
  const tournament = await publishTournament(await newAdmin());
  const captain = await newPlayer();
  const { page } = captain;
  const team = await createFullTeam(captain);
  await registerDirectly(team, tournament);

  await openRegistration(page, tournament.path);
  await expect(text(page, "Ya está inscrito.")).toBeVisible();
  await page.goto(`${team.path}/editar`);
  await page.getByRole("button", { name: "Disolver equipo" }).click();
  const dialog = page.getByRole("dialog", { name: "¿Disolver el equipo?" });
  await dialog.getByLabel("Escribe el nombre del equipo").fill(team.name);
  await dialog.getByRole("button", { name: "Disolver" }).click();
  await expect(
    dialog.getByText("El equipo está inscrito en un torneo que no ha terminado."),
  ).toBeVisible();
  await page.goto("/perfil/riot");
  await page.getByRole("button", { name: /^Desvincular / }).click();
  await page.getByRole("button", { name: "Sí, desvincular" }).click();
  await expect(
    text(page, "La cuenta está inscrita en un torneo que no ha terminado."),
  ).toBeVisible();

  await checkAccessibility(page, tournament.path);
});

test("sin lo necesario no se puede inscribir", async ({
  newAdmin,
  newPlayer,
  page: visitor,
}) => {
  const admin = await newAdmin();
  const draft = await createDraft(admin.page);
  const tournament = await publishTournament(admin);
  const { page, username } = await newPlayer();

  await visitor.goto(tournament.path);
  await visitor.getByRole("link", { name: "Inscribir equipo" }).click();
  await expect(visitor).toHaveURL(/\/auth\/login\?next=.*inscribir$/);

  await page.goto(`${draft.path}/inscribir`);
  await expect(text(page, "This page could not be found.")).toBeVisible();

  await openRegistration(page, tournament.path);
  await expect(
    text(page, "No eres propietario ni manager de ningún equipo."),
  ).toBeVisible();

  const team = await createTeam(page);
  await openRegistration(page, tournament.path);
  await expect(item(page, username)).toContainText("No entra");
  await expect(
    text(page, "Faltan 5 titulares que cumplan los requisitos."),
  ).toBeVisible();
  await linkRiotAccount(username);
  await page.reload();
  await expect(item(page, username)).toContainText("Entra.");
  await expect(
    text(page, "Faltan 4 titulares que cumplan los requisitos."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Inscribir a ${team.name}` }),
  ).toHaveCount(0);

  await checkAccessibility(page, `${tournament.path}/inscribir`);
});

test("sin lugares no se puede inscribir", async ({ newAdmin, newPlayer }) => {
  const admin = await newAdmin();
  await admin.page.goto("/torneos/crear");
  const name = await fillTournament(admin.page);
  await admin.page.getByLabel("Cupo de equipos").fill("4");
  await admin.page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(
    admin.page.getByRole("heading", { level: 1, name }),
  ).toBeVisible();
  const path = new URL(admin.page.url()).pathname;
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  const captain = await newPlayer();
  const { page } = captain;
  const team = await createFullTeam(captain);
  await openRegistration(page, path);
  // El último lugar se ocupa mientras el capitán revisa.
  await fillCapacity({ path });
  await register(page, team);
  await expect(
    page.getByRole("dialog").getByText("Ya no hay lugares."),
  ).toBeVisible();

  await page.reload();
  await expect(text(page, "Ya no hay lugares.")).toBeVisible();
  await page.goto(path);
  await expect(text(page, "Ya no hay lugares.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Inscribir equipo" })).toHaveCount(
    0,
  );
});

test("con equipos inscritos se limita la edición", async ({
  newAdmin,
  newPlayer,
}) => {
  const admin = await newAdmin();
  const { page } = admin;
  const tournament = await publishTournament(admin);
  const team = await createFullTeam(await newPlayer());
  await registerDirectly(team, tournament);

  await page.goto(`${tournament.path}/editar`);
  await expect(text(page, "Ya hay equipos inscritos")).toBeVisible();
  await page.getByLabel("Formato").selectOption("suizo");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(
    text(page, "Con equipos inscritos no cambian la cuota"),
  ).toBeVisible();

  await checkAccessibility(page, tournament.path);
});

test("un admin libera a un jugador", async ({ newAdmin, newPlayer }) => {
  const admin = await newAdmin();
  const { page } = admin;
  const tournament = await publishTournament(admin);
  const captain = await newPlayer();
  const team = await createFullTeam(captain);
  const { username, page: playerPage } = await newPlayer();
  await linkRiotAccount(username);
  await addMember(team, username, "suplente");
  await registerDirectly(team, tournament);

  await page.goto(tournament.path);
  const section = registeredTeams(page);
  await section.getByText(`Jugadores de ${team.name}`).click();
  await section.getByRole("button", { name: `Liberar a ${username}` }).click();
  const dialog = page.getByRole("dialog", { name: "¿Liberar al jugador?" });
  await dialog.getByLabel("Motivo").fill("   ");
  await dialog.getByRole("button", { name: "Liberar" }).click();
  await expect(dialog.getByText("Escribe el motivo.")).toBeVisible();
  await dialog.getByLabel("Motivo").fill("No quería");
  await dialog.getByRole("button", { name: "Liberar" }).click();
  await expect(section.getByText(username)).toHaveCount(0);
  await expect(
    section.getByText(captain.username, { exact: true }),
  ).toBeVisible();

  await openNotifications(playerPage);
  await expect(notification(playerPage, tournament.name)).toContainText(
    "Ya no estás en la inscripción",
  );
});

test("solo un admin cancela una inscripción", async ({
  newAdmin,
  newPlayer,
}) => {
  const admin = await newAdmin();
  const { page } = admin;
  const tournament = await publishTournament(admin);
  const captain = await newPlayer();
  const team = await createFullTeam(captain);
  await registerDirectly(team, tournament);

  await page.goto(tournament.path);
  const section = registeredTeams(page);
  await section
    .getByRole("button", { name: `Cancelar inscripción de ${team.name}` })
    .click();
  const dialog = page.getByRole("dialog", { name: "¿Cancelar la inscripción?" });
  const submit = dialog.getByRole("button", { name: "Cancelar inscripción" });

  // El formulario del admin, enviado con la sesión del capitán.
  const adminCookies = await admin.context.cookies();
  await dialog.getByLabel("Motivo").fill("Error");
  await admin.context.clearCookies();
  await admin.context.addCookies(await captain.context.cookies());
  await submit.click();
  await expect(
    dialog.getByText("No tienes permiso para hacer esto."),
  ).toBeVisible();

  await admin.context.clearCookies();
  await admin.context.addCookies(adminCookies);
  await dialog.getByLabel("Motivo").fill("Error");
  await submit.click();
  await expect(section).toContainText("No hay equipos inscritos.");

  await captain.page.goto(tournament.path);
  await expect(
    registeredTeams(captain.page).getByRole("heading"),
  ).toHaveText("Equipos inscritos (0 de 16)");
});
