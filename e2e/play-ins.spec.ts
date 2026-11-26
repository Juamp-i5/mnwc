import { checkAccessibility } from "./accessibility";
import { closeRegistration, playStageDirectly, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { expect, expectStatus, fillTournament, publish, test } from "./tournaments";

test("los play-ins completan la llave con las semillas que no caben", async ({
  newAdmin,
  newPlayer,
}) => {
  // Siete cuentas y cinco partidos: tarda más que una prueba normal.
  test.slow();
  const admin = await newAdmin();
  await admin.page.goto("/torneos/crear");
  const name = await fillTournament(admin.page);
  await admin.page.getByLabel("Formato").selectOption("play_ins");
  await admin.page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(admin.page.getByRole("heading", { level: 1, name })).toBeVisible();
  const tournament = { path: new URL(admin.page.url()).pathname };
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  const teams: Team[] = [];
  for (let i = 0; i < 6; i++) {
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
  // Llave de 4: 1 y 2 entran directo; 3-6 y 4-5 juegan play-ins.
  const playIns = admin.page.getByRole("region", { name: "Play-ins" });
  await expect(playIns.getByRole("listitem")).toHaveCount(2);
  await expect(
    playIns.getByRole("link", { name: `Ver partido: ${teams[2].name} contra ${teams[5].name}` }),
  ).toBeVisible();
  await checkAccessibility(admin.page, tournament.path);
  await admin.page.setViewportSize({ width: 1280, height: 720 });

  // Gana siempre la mejor semilla.
  await playStageDirectly(tournament, 1);
  await admin.page.goto(tournament.path);
  await admin.page.getByRole("button", { name: "Cerrar play-ins" }).click();
  const bracket = admin.page.getByRole("region", { name: "Llave" });
  await expect(
    bracket.getByRole("link", { name: `Ver partido: ${teams[0].name} contra ${teams[3].name}` }),
  ).toBeVisible();
  await expect(
    bracket.getByRole("link", { name: `Ver partido: ${teams[1].name} contra ${teams[2].name}` }),
  ).toBeVisible();

  await playStageDirectly(tournament, 2);
  await admin.page.goto(tournament.path);
  await admin.page.getByRole("button", { name: "Finalizar torneo" }).click();
  await admin.page
    .getByRole("dialog", { name: "¿Finalizar el torneo?" })
    .getByRole("button", { name: "Finalizar torneo" })
    .click();
  await expectStatus(admin.page, "Finalizado");
  await expect(
    admin.page.getByRole("region", { name: "Posiciones" }).getByRole("listitem"),
  ).toHaveText([
    `1.º${teams[0].name}`,
    `2.º${teams[1].name}`,
    `3.º${teams[2].name}`,
    `3.º${teams[3].name}`,
    `5.º${teams[4].name}`,
    `5.º${teams[5].name}`,
  ]);
});
