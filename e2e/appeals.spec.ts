import { closeRegistration, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { type Player } from "./teams";
import { createDraft, expect, expectStatus, publish, test } from "./tournaments";

test("un equipo apela y un admin responde", async ({ newAdmin, newPlayer }) => {
  test.slow();
  const admin = await newAdmin();
  const tournament = await createDraft(admin.page);
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");
  const captains: Player[] = [];
  const teams: Team[] = [];
  for (let i = 0; i < 4; i++) {
    captains.push(await newPlayer());
    teams.push(await createFullTeam(captains[i]));
    await registerDirectly(teams[i], tournament);
  }
  await closeRegistration(tournament);
  await admin.page.goto(tournament.path);
  await admin.page
    .getByRole("region", { name: "Iniciar torneo" })
    .getByRole("button", { name: "Iniciar torneo" })
    .click();
  await expectStatus(admin.page, "En curso");

  // El capitán del equipo 1 apela su partido.
  const { page } = captains[0];
  const matchLink = `Ver partido: ${teams[0].name} contra ${teams[3].name}`;
  await page.goto(tournament.path);
  await page.getByRole("link", { name: matchLink }).click();
  const appeals = page.getByRole("region", { name: "Apelaciones" });
  await appeals.getByRole("combobox", { name: "¿De qué es?" }).selectOption("otro");
  await appeals
    .getByRole("textbox", { name: "Qué pasó" })
    .fill("El rival jugó con alguien que no está en su roster.");
  await appeals.getByRole("button", { name: "Enviar apelación" }).click();
  await expect(appeals).toContainText("Abierta");
  await expect(appeals.getByRole("button", { name: "Enviar apelación" })).toHaveCount(0);

  // El admin la ve en el torneo y la rechaza con su respuesta.
  await admin.page.goto(tournament.path);
  const open = admin.page.getByRole("region", { name: "Apelaciones abiertas (1)" });
  await open.getByRole("link", { name: "Por otro problema" }).click();
  const review = admin.page.getByRole("region", { name: "Apelaciones" });
  await review.getByRole("combobox", { name: "Decisión" }).selectOption("false");
  await review
    .getByRole("textbox", { name: "Respuesta" })
    .fill("Ese jugador sí estaba inscrito como suplente.");
  await review.getByRole("button", { name: "Resolver apelación" }).click();
  await expect(review).toContainText("Rechazada");

  await page.reload();
  await expect(appeals).toContainText("Rechazada");
  await expect(appeals).toContainText("Ese jugador sí estaba inscrito como suplente.");
  // Ya resuelta, puede apelar otra vez.
  await expect(appeals.getByRole("button", { name: "Enviar apelación" })).toBeVisible();
});
