import { checkAccessibility } from "./accessibility";
import { runInDatabase } from "./database";
import { closeRegistration, playStageDirectly, type Team } from "./matches";
import { notification, openNotifications } from "./notifications";
import { createFullTeam, registerDirectly } from "./registrations";
import { type Player } from "./teams";
import { createDraft, expect, expectStatus, publish, test } from "./tournaments";

const PDF = Buffer.from("%PDF-1.4\n%comprobante de prueba\n%%EOF\n");

test("el admin paga el premio con comprobante y el capitán lo ve", async ({
  newAdmin,
  newPlayer,
  page: visitor,
}) => {
  test.slow();
  const admin = await newAdmin();
  const tournament = await createDraft(admin.page);
  // Gratis con bolsa fija de 100 USD, que pone el organizador.
  const slug = tournament.path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  await runInDatabase(
    `update public.torneos set bolsa_fija_centavos = 10000 where slug = '${slug}'`,
  );
  await admin.page.reload();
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
  // Gana siempre la mejor semilla: campeón el equipo 1.
  await playStageDirectly(tournament, 1);
  await admin.page.goto(tournament.path);
  await admin.page.getByRole("button", { name: "Finalizar torneo" }).click();
  await admin.page
    .getByRole("dialog", { name: "¿Finalizar el torneo?" })
    .getByRole("button", { name: "Finalizar torneo" })
    .click();
  await expectStatus(admin.page, "Finalizado");

  // El podio queda en el perfil público de quienes jugaron.
  await visitor.goto(`/jugadores/${captains[0].username}`);
  await expect(
    visitor.getByRole("region", { name: "Podios" }).getByRole("listitem"),
  ).toContainText([`Campeón · ${tournament.name}con ${teams[0].name}`]);
  await visitor.goto(`/jugadores/${captains[1].username}`);
  await expect(
    visitor.getByRole("region", { name: "Podios" }).getByRole("listitem"),
  ).toContainText([/2\.º lugar · /]);

  const prizes = admin.page.getByRole("region", { name: "Premios" });
  await expect(prizes).toContainText(`1.º lugar: ${teams[0].name}`);
  await expect(prizes).toContainText("Por pagar");
  await prizes
    .getByLabel("Comprobante del pago")
    .setInputFiles({ name: "pago.pdf", mimeType: "application/pdf", buffer: PDF });
  await prizes.getByRole("button", { name: "Marcar pagado" }).click();
  await expect(prizes).toContainText("Pagado; falta verificar");
  await prizes.getByRole("button", { name: "Verificar el premio del 1.º lugar" }).click();
  await admin.page
    .getByRole("dialog", { name: "¿Verificar el pago?" })
    .getByRole("button", { name: "Verificar" })
    .click();
  await expect(prizes).toContainText("Pagado y verificado");
  await checkAccessibility(admin.page, tournament.path);

  const [champion, runnerUp] = captains;
  // También tiene sin leer los avisos de sus partidos.
  await champion.page.goto("/");
  await openNotifications(champion.page);
  await notification(champion.page, "Se pagó tu premio").getByRole("button").click();
  await expect(champion.page).toHaveURL(tournament.path);
  await expect(
    champion.page.getByRole("region", { name: "Premios" }).getByRole("link", { name: /^Ver comprobante/ }),
  ).toHaveAttribute("href", /\/storage\/v1\/object\/sign\/comprobantes\//);

  await runnerUp.page.goto(tournament.path);
  await expect(runnerUp.page.getByRole("region", { name: "Premios" })).toHaveCount(0);
  await visitor.goto(tournament.path);
  await expect(visitor.getByRole("region", { name: "Posiciones" })).toBeVisible();
  await expect(visitor.getByRole("region", { name: "Premios" })).toHaveCount(0);
});
