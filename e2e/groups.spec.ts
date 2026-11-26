import { checkAccessibility } from "./accessibility";
import { closeRegistration, playStageDirectly, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { expect, expectStatus, fillTournament, publish, test } from "./tournaments";

test("una fase de grupos pasa a una llave con los primeros de cada grupo", async ({
  newAdmin,
  newPlayer,
}) => {
  // Siete cuentas y nueve partidos: tarda más que una prueba normal.
  test.slow();
  const admin = await newAdmin();
  await admin.page.goto("/torneos/crear");
  const name = await fillTournament(admin.page);
  await admin.page.getByLabel("Formato").selectOption("grupos");
  await admin.page.getByLabel("Equipos por grupo").fill("3");
  await admin.page.getByLabel("Pasan por grupo").fill("2");
  await admin.page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(admin.page.getByRole("heading", { level: 1, name })).toBeVisible();
  const tournament = { path: new URL(admin.page.url()).pathname };
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  // Todos en Oro IV: la siembra es el orden de inscripción.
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
  // Serpiente: A = 1, 4, 5 · B = 2, 3, 6.
  const groups = admin.page.getByRole("region", { name: "Grupos" });
  await expect(groups.getByRole("table", { name: "Posiciones del Grupo A" }).getByRole("rowheader"))
    .toHaveText([teams[0], teams[3], teams[4]].map(({ name }) => name));
  await expect(groups.getByRole("table", { name: "Posiciones del Grupo B" }).getByRole("rowheader"))
    .toHaveText([teams[1], teams[2], teams[5]].map(({ name }) => name));
  await checkAccessibility(admin.page, tournament.path);
  await admin.page.setViewportSize({ width: 1280, height: 720 });

  // Gana siempre la mejor semilla.
  await playStageDirectly(tournament, 1);
  await admin.page.goto(tournament.path);
  await expect(admin.page.getByRole("button", { name: "Finalizar torneo" })).toHaveCount(0);
  await admin.page.getByRole("button", { name: "Cerrar fase de grupos" }).click();
  const bracket = admin.page.getByRole("region", { name: "Llave" });
  await expect(bracket.getByRole("heading", { name: "Semifinales" })).toBeVisible();
  // 1.º A contra 2.º B y 1.º B contra 2.º A.
  await expect(
    bracket.getByRole("link", { name: `Ver partido: ${teams[0].name} contra ${teams[2].name}` }),
  ).toBeVisible();
  await expect(
    bracket.getByRole("link", { name: `Ver partido: ${teams[1].name} contra ${teams[3].name}` }),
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
