import { checkAccessibility } from "./accessibility";
import { closeRegistration, expectMatchState, openMatch, report, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { type Player } from "./teams";
import { createDraft, expect, expectStatus, publish, test } from "./tournaments";
import { text } from "./fixtures";

// PNG de 1×1.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

test("un capitán reporta con captura y un admin corrige el resultado", async ({
  newAdmin,
  newPlayer,
}) => {
  test.slow();
  const admin = await newAdmin();
  const tournament = await createDraft(admin.page);
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  const captains: Player[] = [];
  const teams: Team[] = [];
  for (let i = 0; i < 4; i++) {
    const captain = await newPlayer();
    teams.push(await createFullTeam(captain));
    await registerDirectly(teams[i], tournament);
    captains.push(captain);
  }
  await closeRegistration(tournament);
  await admin.page.goto(tournament.path);
  await admin.page
    .getByRole("region", { name: "Iniciar torneo" })
    .getByRole("button", { name: "Iniciar torneo" })
    .click();
  await expectStatus(admin.page, "En curso");

  // Semifinal 1 (1 contra 4): reporta el 1 con captura.
  const [c1, , , c4] = captains;
  await openMatch(c1.page, tournament.path, teams[0], teams[3]);
  await c1.page
    .getByRole("region", { name: "Reportar resultado" })
    .getByLabel("Captura del resultado (opcional)")
    .setInputFiles({ name: "resultado.png", mimeType: "image/png", buffer: PNG });
  await report(c1.page, teams[0], "2-0");
  await expect(text(c1.page, "Tu equipo ya reportó")).toBeVisible();

  await openMatch(c4.page, tournament.path, teams[0], teams[3]);
  const capture = c4.page.getByRole("region", { name: "Reportes" }).getByRole("link", {
    name: /^Ver captura/,
  });
  await expect(capture).toHaveAttribute("href", /\/storage\/v1\/object\/sign\/capturas\//);
  await checkAccessibility(c4.page, new URL(c4.page.url()).pathname);
  await c4.page.setViewportSize({ width: 1280, height: 720 });
  await report(c4.page, teams[0], "2-0");
  await expectMatchState(c4.page, "Terminado");

  // El admin corrige: ganó el 4.
  await openMatch(admin.page, tournament.path, teams[0], teams[3]);
  const correct = admin.page.getByRole("region", { name: "Corregir resultado" });
  await correct.getByLabel("Ganador", { exact: true }).selectOption({ label: teams[3].name });
  await correct.getByLabel("Marcador del ganador").selectOption("2-1");
  await correct.getByLabel(/Motivo/).fill("La captura muestra que ganó el equipo 4");
  await correct.getByRole("button", { name: "Corregir resultado" }).click();
  await expect(correct.getByText("Resultado corregido.")).toBeVisible();
  await admin.page.reload();
  await expect(
    admin.page.getByRole("region", { name: "Detalles" }).getByText(teams[3].name, { exact: true }),
  ).toBeVisible();
});
