import { closeRegistration, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { createDraft, expect, expectStatus, inDays, publish, test } from "./tournaments";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("portada, fin del torneo y calendario de partidos", async ({
  newAdmin,
  newPlayer,
  page: visitor,
}) => {
  test.slow();
  const admin = await newAdmin();
  const tournament = await createDraft(admin.page);

  // La fecha de fin, desde el formulario.
  await admin.page.getByRole("link", { name: "Editar" }).click();
  await admin.page.getByRole("textbox", { name: "Termina el torneo (opcional)" }).fill(inDays(10));
  await admin.page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(admin.page).toHaveURL(tournament.path);

  // La portada.
  await admin.page.getByLabel("Portada").setInputFiles({
    name: "portada.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await admin.page.getByRole("button", { name: "Subir portada" }).click();
  await expect(admin.page.getByText("Portada actualizada.")).toBeVisible();

  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");
  const teams: Team[] = [];
  for (let i = 0; i < 4; i++) {
    teams.push(await createFullTeam(await newPlayer()));
    await registerDirectly(teams[i], tournament);
  }
  await closeRegistration(tournament);
  await admin.page.goto(tournament.path);
  await admin.page
    .getByRole("region", { name: "Iniciar torneo" })
    .getByRole("button", { name: "Iniciar torneo" })
    .click();
  await expectStatus(admin.page, "En curso");

  // Programa el primer partido.
  await admin.page
    .getByRole("link", { name: `Ver partido: ${teams[0].name} contra ${teams[3].name}` })
    .click();
  const schedule = admin.page.getByRole("region", { name: "Programar partido" });
  await schedule.getByRole("textbox", { name: "Fecha y hora" }).fill(inDays(1));
  await schedule.getByRole("button", { name: "Guardar hora" }).click();
  await expect(schedule.getByText("Partido programado.")).toBeVisible();

  // Sin sesión: portada, fin, calendario y equipos que llevan a su página.
  await visitor.goto(tournament.path);
  await expect(visitor.getByRole("img", { name: `Portada de ${tournament.name}` })).toBeVisible();
  await expect(visitor.getByRole("main")).toContainText("Termina");
  const calendar = visitor.getByRole("region", { name: "Calendario" });
  await expect(calendar).toContainText("18:00 (tu hora, GMT-6)");
  await expect(calendar).toContainText(`${teams[0].name} contra ${teams[3].name}`);
  await visitor.getByRole("link", { name: teams[0].name, exact: true }).first().click();
  await expect(visitor).toHaveURL(teams[0].path);
});
