import { checkAccessibility } from "./accessibility";
import { closeRegistration, playStageDirectly, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { expect, expectStatus, fillTournament, publish, test } from "./tournaments";

test("en doble eliminación se cae a perdedores y la gran final decide", async ({
  newAdmin,
  newPlayer,
}) => {
  // Cinco cuentas y seis partidos: tarda más que una prueba normal.
  test.slow();
  const admin = await newAdmin();
  await admin.page.goto("/torneos/crear");
  const name = await fillTournament(admin.page);
  await admin.page.getByLabel("Formato").selectOption("doble_eliminacion");
  await admin.page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(admin.page.getByRole("heading", { level: 1, name })).toBeVisible();
  const tournament = { path: new URL(admin.page.url()).pathname };
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  const teams: Team[] = [];
  for (let i = 0; i < 4; i++) {
    const team = await createFullTeam(await newPlayer());
    await registerDirectly(team, tournament);
    teams.push(team);
  }
  await closeRegistration(tournament);

  await admin.page.goto(tournament.path);
  await admin.page
    .getByRole("region", { name: "Iniciar torneo" })
    .getByRole("button", { name: "Iniciar torneo" })
    .click();
  await expectStatus(admin.page, "En curso");
  const bracket = admin.page.getByRole("region", { name: "Llave" });
  for (const heading of ["Ganadores, ronda 1", "Final de ganadores", "Final de perdedores", "Gran final", "Reinicio de la gran final"]) {
    await expect(bracket.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }
  await checkAccessibility(admin.page, tournament.path);
  await admin.page.setViewportSize({ width: 1280, height: 720 });

  // Gana siempre la mejor semilla: la 1 gana la gran final y no hay reinicio.
  await playStageDirectly(tournament, 1);
  await admin.page.goto(tournament.path);
  await expect(
    bracket.getByRole("heading", { name: "Reinicio de la gran final", exact: true }),
  ).toHaveCount(0);
  await admin.page.getByRole("button", { name: "Finalizar torneo" }).click();
  await admin.page
    .getByRole("dialog", { name: "¿Finalizar el torneo?" })
    .getByRole("button", { name: "Finalizar torneo" })
    .click();
  await expectStatus(admin.page, "Finalizado");
  await expect(
    admin.page.getByRole("region", { name: "Posiciones" }).getByRole("listitem"),
  ).toHaveText(teams.map(({ name }, index) => `${index + 1}.º${name}`));
});
