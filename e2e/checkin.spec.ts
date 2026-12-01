import { runInDatabase } from "./database";
import { closeRegistration, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { type Player } from "./teams";
import { createDraft, expect, expectStatus, publish, test } from "./tournaments";

test("check-in: quien no lo hace a tiempo pierde por ausencia", async ({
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
  // El torneo empieza ahora: el check-in ya está abierto.
  const slug = tournament.path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  await runInDatabase(
    `update public.torneos set inicio_en = now() - interval '1 minute' where slug = '${slug}'`,
  );

  // El capitán del equipo 1 hace check-in en su partido contra el 4.
  const { page } = captains[0];
  await page.goto(tournament.path);
  await page
    .getByRole("link", { name: `Ver partido: ${teams[0].name} contra ${teams[3].name}` })
    .click();
  const checkIn = page.getByRole("region", { name: "Check-in" });
  await expect(checkIn.getByRole("listitem")).toHaveText([
    `${teams[0].name}Pendiente`,
    `${teams[3].name}Pendiente`,
  ]);
  await checkIn.getByRole("button", { name: "Hacer check-in" }).click();
  await expect(checkIn.getByRole("listitem").first()).toHaveText(
    `${teams[0].name}Hizo check-in`,
  );
  await expect(checkIn.getByRole("button", { name: "Hacer check-in" })).toHaveCount(0);

  // Pasa el plazo sin que el equipo 4 llegue: la tarea lo cierra.
  await runInDatabase(
    `update public.partidos p
     set listo_en = now() - interval '20 minutes', programado_en = now() - interval '20 minutes'
     from public.torneos t
     where t.id = p.torneo_id and t.slug = '${slug}' and p.estado = 'listo';
     select privado.cerrar_checkins();`,
  );
  await page.reload();
  await expect(page.getByRole("main")).toContainText(`Ganador${teams[0].name}`);
  await expect(page.getByRole("main")).toContainText("W.O.");
});
