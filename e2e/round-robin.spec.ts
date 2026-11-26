import { checkAccessibility } from "./accessibility";
import {
  closeRegistration,
  expectMatchState,
  openMatch,
  report,
  type Team,
} from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { type Player } from "./teams";
import { expect, expectStatus, fillTournament, publish, test } from "./tournaments";

test("una liga se juega ronda por ronda y termina por la tabla", async ({
  newAdmin,
  newPlayer,
}) => {
  // Cinco cuentas y seis partidos: tarda más que una prueba normal.
  test.slow();
  const admin = await newAdmin();
  await admin.page.goto("/torneos/crear");
  const name = await fillTournament(admin.page);
  await admin.page.getByLabel("Formato").selectOption("round_robin");
  await admin.page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(admin.page.getByRole("heading", { level: 1, name })).toBeVisible();
  const tournament = { path: new URL(admin.page.url()).pathname };
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  const captains: Player[] = [];
  const teams: Team[] = [];
  for (let i = 0; i < 4; i++) {
    const captain = await newPlayer();
    const team = await createFullTeam(captain);
    await registerDirectly(team, tournament);
    captains.push(captain);
    teams.push(team);
  }
  await closeRegistration(tournament);

  await admin.page.goto(tournament.path);
  const start = admin.page.getByRole("region", { name: "Iniciar torneo" });
  await expect(start.getByLabel("Final")).toHaveCount(0);
  await start.getByRole("button", { name: "Iniciar torneo" }).click();
  await expectStatus(admin.page, "En curso");
  const table = admin.page.getByRole("region", { name: "Tabla" });
  await expect(table.getByRole("row")).toHaveCount(5);
  await expect(admin.page.getByRole("region", { name: "Ronda 2" })).toContainText(
    "Esperando rivales",
  );
  await checkAccessibility(admin.page, tournament.path);
  await admin.page.setViewportSize({ width: 1280, height: 720 });

  // Semillas en orden de inscripción. Calendario: 1-4, 2-3 · 1-3, 4-2 · 1-2, 3-4.
  const play = async (a: number, b: number, winner: number) => {
    for (const index of [a, b]) {
      await openMatch(captains[index].page, tournament.path, teams[a], teams[b]);
      await report(captains[index].page, teams[winner], "2-0");
    }
    await expectMatchState(captains[b].page, "Terminado");
  };
  await play(0, 3, 0);
  await play(1, 2, 1);
  await play(0, 2, 0);
  await play(3, 1, 1);
  await play(0, 1, 0);
  await play(2, 3, 2);

  await admin.page.goto(tournament.path);
  await expect(table.getByRole("rowheader")).toHaveText(teams.map(({ name }) => name));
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
