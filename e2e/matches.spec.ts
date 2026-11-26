import { type Page } from "@playwright/test";
import { checkAccessibility } from "./accessibility";
import { runInDatabase } from "./database";
import { expectUnread, notification, openNotifications } from "./notifications";
import { createFullTeam, registerDirectly } from "./registrations";
import { type Player } from "./teams";
import { createDraft, expect, expectStatus, publish, test } from "./tournaments";

type Team = { name: string; path: string };

async function closeRegistration({ path }: { path: string }) {
  const slug = path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  await runInDatabase(
    `update public.torneos set inscripcion_cierra_en = now() - interval '1 minute'
     where slug = '${slug}'`,
  );
}

/** Abre el partido de esos dos equipos desde la llave. */
async function openMatch(page: Page, tournamentPath: string, a: Team, b: Team) {
  await page.goto(tournamentPath);
  await page.getByRole("link", { name: `Ver partido: ${a.name} contra ${b.name}` }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: `${a.name} contra ${b.name}` }),
  ).toBeVisible();
}

async function report(page: Page, winner: Team, score: string) {
  const form = page.getByRole("region", { name: "Reportar resultado" });
  await form.getByLabel("Ganador", { exact: true }).selectOption({ label: winner.name });
  await form.getByLabel("Marcador del ganador").selectOption(score);
  await form.getByRole("button", { name: "Enviar resultado" }).click();
}

function expectMatchState(page: Page, state: string) {
  return expect(page.getByRole("main").getByText(state, { exact: true })).toBeVisible();
}

test("un torneo de eliminación directa se juega de principio a fin", async ({
  newAdmin,
  newPlayer,
}) => {
  // Cinco cuentas y cuatro partidos: tarda más que una prueba normal.
  test.slow();
  const admin = await newAdmin();
  const tournament = await createDraft(admin.page);
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  // Todos en Oro IV: la siembra es el orden de inscripción.
  const captains: Player[] = [];
  const teams: Team[] = [];
  for (let i = 0; i < 4; i++) {
    const captain = await newPlayer();
    const team = await createFullTeam(captain);
    await registerDirectly(team, tournament);
    captains.push(captain);
    teams.push(team);
  }
  const [c1, c2, c3, c4] = captains;
  const [t1, t2, t3, t4] = teams;
  await closeRegistration(tournament);

  await admin.page.goto(tournament.path);
  const start = admin.page.getByRole("region", { name: "Iniciar torneo" });
  await expect(start.getByRole("listitem")).toHaveText(teams.map(({ name }) => name));
  await start.getByRole("button", { name: "Iniciar torneo" }).click();
  await expectStatus(admin.page, "En curso");
  const bracket = admin.page.getByRole("region", { name: "Llave" });
  await expect(bracket.getByRole("heading", { name: "Semifinales" })).toBeVisible();
  await expect(bracket.getByRole("heading", { name: "Final", exact: true })).toBeVisible();
  await checkAccessibility(admin.page, tournament.path);

  // Semifinal 1: los dos reportes coinciden.
  await c1.page.goto("/");
  await expectUnread(c1.page, 1);
  await openNotifications(c1.page);
  await notification(c1.page, `${t1.name} contra ${t4.name}`).getByRole("button").click();
  await expect(c1.page.getByRole("heading", { level: 1 })).toHaveText(
    `${t1.name} contra ${t4.name}`,
  );
  await expectMatchState(c1.page, "Por jugar");
  await report(c1.page, t1, "2-0");
  await expect(c1.page.getByText("Tu equipo ya reportó")).toBeVisible();

  await openMatch(c4.page, tournament.path, t1, t4);
  await report(c4.page, t1, "2-0");
  await expectMatchState(c4.page, "Terminado");
  await expect(c4.page.getByRole("region", { name: "Reportes" }).getByRole("listitem"))
    .toHaveCount(2);

  // Semifinal 2: no coinciden y decide el admin.
  await openMatch(c2.page, tournament.path, t2, t3);
  await report(c2.page, t2, "2-1");
  await openMatch(c3.page, tournament.path, t2, t3);
  await report(c3.page, t3, "2-0");
  await expectMatchState(c3.page, "En revisión: los reportes no coinciden");

  await admin.page.goto(tournament.path);
  await admin.page
    .getByRole("region", { name: "Partidos" })
    .getByRole("link", { name: `${t2.name} contra ${t3.name}` })
    .click();
  await expect(admin.page).toHaveURL(/\/partidos\/\d+$/);
  await checkAccessibility(admin.page, new URL(admin.page.url()).pathname);
  await admin.page.setViewportSize({ width: 1280, height: 720 });
  const resolve = admin.page.getByRole("region", { name: "Resolver como admin" });
  await resolve.getByLabel("Ganador", { exact: true }).selectOption({ label: t3.name });
  await resolve.getByLabel("Marcador del ganador").selectOption("2-1");
  await resolve.getByLabel(/Motivo/).fill("La captura muestra que ganó el equipo 3");
  await resolve.getByRole("button", { name: "Resolver partido" }).click();
  await expectMatchState(admin.page, "Terminado");

  // La final es BO5.
  await openMatch(c1.page, tournament.path, t1, t3);
  await report(c1.page, t1, "3-1");
  await openMatch(c3.page, tournament.path, t1, t3);
  await report(c3.page, t1, "3-1");
  await expectMatchState(c3.page, "Terminado");

  await admin.page.goto(tournament.path);
  await admin.page.getByRole("button", { name: "Finalizar torneo" }).click();
  await admin.page
    .getByRole("dialog", { name: "¿Finalizar el torneo?" })
    .getByRole("button", { name: "Finalizar torneo" })
    .click();
  await expectStatus(admin.page, "Finalizado");
  await expect(
    admin.page.getByRole("region", { name: "Posiciones" }).getByRole("listitem"),
  ).toHaveText([`1.º${t1.name}`, `2.º${t3.name}`, `3.º${t2.name}`, `3.º${t4.name}`]);
});
