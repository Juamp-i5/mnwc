import { checkAccessibility } from "./accessibility";
import { runInDatabase } from "./database";
import { text } from "./fixtures";
import { closeRegistration, playStageDirectly, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { createDraft, expect, expectStatus, publish, test } from "./tournaments";

test("un torneo jugado llena el ranking y el salón de la fama", async ({
  newAdmin,
  newPlayer,
  page: visitor,
}) => {
  test.slow();
  const admin = await newAdmin();
  const tournament = await createDraft(admin.page);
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
  // Gana siempre la mejor semilla: campeón el 1 y finalista el 2.
  await playStageDirectly(tournament, 1);
  await admin.page.goto(tournament.path);
  await admin.page.getByRole("button", { name: "Finalizar torneo" }).click();
  await admin.page
    .getByRole("dialog", { name: "¿Finalizar el torneo?" })
    .getByRole("button", { name: "Finalizar torneo" })
    .click();
  await expectStatus(admin.page, "Finalizado");

  // El ranking, sin sesión y buscando al campeón.
  await visitor.goto("/");
  await visitor.getByRole("banner").getByRole("link", { name: "Ranking" }).click();
  await expect(visitor).toHaveURL("/ranking");
  await visitor.getByRole("searchbox", { name: "Equipo" }).fill(teams[0].name);
  await visitor.getByRole("button", { name: "Buscar" }).click();
  await expect(visitor).toHaveURL(/q=/);
  const row = (team: Team) => visitor.getByRole("row").filter({ hasText: team.name });
  // Series, ganadas, perdidas, % de victorias y podios.
  await expect(row(teams[0])).toContainText(/2\s*2\s*0\s*100\s%\s*1$/);

  // Ordenar conserva la búsqueda.
  await visitor.getByRole("link", { name: "Podios" }).click();
  await expect(visitor).toHaveURL(/orden=podios/);
  await expect(visitor.getByRole("searchbox", { name: "Equipo" })).toHaveValue(teams[0].name);
  await expect(
    visitor.getByRole("columnheader", { name: "Podios" }),
  ).toHaveAttribute("aria-sort", "descending");

  // El salón de la fama, filtrado por el torneo.
  await visitor.getByRole("link", { name: "Salón de la fama" }).click();
  await visitor.getByRole("combobox", { name: "Torneo" }).selectOption({ label: tournament.name });
  await visitor.getByRole("button", { name: "Ver" }).click();
  const podium = visitor.getByRole("region", { name: tournament.name });
  await expect(
    podium.getByRole("listitem").filter({ hasText: "Campeón" }),
  ).toContainText(teams[0].name);
  await expect(
    podium.getByRole("listitem").filter({ hasText: "2.º lugar" }),
  ).toContainText(teams[1].name);

  // Un torneo cancelado deja de contar.
  const slug = tournament.path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  await runInDatabase(
    `update public.torneos set estado = 'cancelado' where slug = '${slug}'`,
  );
  await visitor.goto(`/ranking?q=${encodeURIComponent(teams[0].name)}`);
  await expect(text(visitor, `Ningún equipo con "${teams[0].name}"`)).toBeVisible();
});

test("ranking y salón de la fama son accesibles", async ({ page }) => {
  await checkAccessibility(page, "/ranking");
  await page.setViewportSize({ width: 1280, height: 720 });
  await checkAccessibility(page, "/salon-de-la-fama");
});
