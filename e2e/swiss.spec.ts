import { checkAccessibility } from "./accessibility";
import { closeRegistration, playStageDirectly, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { expect, expectStatus, fillTournament, publish, test } from "./tournaments";

test("un suizo se juega ronda por ronda y lo gana el de más victorias", async ({
  newAdmin,
  newPlayer,
}) => {
  // Seis cuentas y tres rondas: tarda más que una prueba normal.
  test.slow();
  const admin = await newAdmin();
  await admin.page.goto("/torneos/crear");
  const name = await fillTournament(admin.page);
  await admin.page.getByLabel("Formato").selectOption("suizo");
  await admin.page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(admin.page.getByRole("heading", { level: 1, name })).toBeVisible();
  const tournament = { path: new URL(admin.page.url()).pathname };
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  const teams: Team[] = [];
  for (let i = 0; i < 5; i++) {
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
  const table = admin.page.getByRole("region", { name: "Tabla" });
  await expect(table.getByRole("columnheader", { name: "Bu." })).toBeVisible();
  // Con 5 equipos descansa la última semilla.
  await expect(admin.page.getByRole("region", { name: "Ronda 1" })).toContainText("Pasa sin jugar");
  await checkAccessibility(admin.page, tournament.path);
  await admin.page.setViewportSize({ width: 1280, height: 720 });

  // Gana siempre la mejor semilla.
  for (const round of [2, 3]) {
    await playStageDirectly(tournament, 1);
    await admin.page.goto(tournament.path);
    await expect(admin.page.getByRole("button", { name: "Finalizar torneo" })).toHaveCount(0);
    await admin.page.getByRole("button", { name: `Generar ronda ${round}` }).click();
    await admin.page
      .getByRole("dialog", { name: `¿Generar la ronda ${round} de 3?` })
      .getByRole("button", { name: "Generar ronda" })
      .click();
    await expect(admin.page.getByRole("region", { name: `Ronda ${round}` })).toBeVisible();
  }
  await playStageDirectly(tournament, 1);

  await admin.page.goto(tournament.path);
  await expect(admin.page.getByRole("button", { name: /^Generar ronda/ })).toHaveCount(0);
  await admin.page.getByRole("button", { name: "Finalizar torneo" }).click();
  await admin.page
    .getByRole("dialog", { name: "¿Finalizar el torneo?" })
    .getByRole("button", { name: "Finalizar torneo" })
    .click();
  await expectStatus(admin.page, "Finalizado");
  await expect(
    admin.page.getByRole("region", { name: "Posiciones" }).getByRole("listitem").first(),
  ).toHaveText(`1.º${teams[0].name}`);
});
