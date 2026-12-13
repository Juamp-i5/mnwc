import { runInDatabase } from "./database";
import { closeRegistration, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { createDraft, expect, expectStatus, publish, test } from "./tournaments";

function slugOf({ path }: { path: string }) {
  const slug = path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  return slug;
}

/** Pone la hora del partido listo de ese equipo, en el pasado. */
async function scheduleAgo(tournament: { path: string }, team: Team, interval: string) {
  expect(interval).toMatch(/^\d+ (hours|days)$/);
  await runInDatabase(
    `update public.partidos p set programado_en = now() - interval '${interval}'
     from public.etapas e, public.torneos t, public.participantes_etapa pe,
       public.inscripciones i, public.equipos eq
     where e.id = p.etapa_id and t.id = e.torneo_id and t.slug = '${slugOf(tournament)}'
       and p.estado = 'listo'
       and pe.id in (p.participante_a_id, p.participante_b_id)
       and i.id = pe.inscripcion_id and eq.id = i.equipo_id
       and eq.slug = '${slugOf(team)}'`,
  );
}

test("la barra marca en juego solo los partidos de las últimas horas", async ({
  newAdmin,
  newPlayer,
}) => {
  test.slow();
  const admin = await newAdmin();
  const tournament = await createDraft(admin.page);
  await publish(admin.page);
  await expectStatus(admin.page, "Inscripciones abiertas");

  const teams: Team[] = [];
  for (let i = 0; i < 4; i++) {
    const team = await createFullTeam(await newPlayer());
    await registerDirectly(team, tournament);
    teams.push(team);
  }
  const [t1, t2, t3, t4] = teams;
  await closeRegistration(tournament);

  await admin.page.goto(tournament.path);
  await admin.page
    .getByRole("region", { name: "Iniciar torneo" })
    .getByRole("button", { name: "Iniciar torneo" })
    .click();
  await expectStatus(admin.page, "En curso");

  // Semifinales: una empezó hace 1 hora y la otra hace 2 días.
  await scheduleAgo(tournament, t1, "1 hours");
  await scheduleAgo(tournament, t2, "2 days");

  await admin.page.goto("/");
  const strip = admin.page.getByRole("region", { name: "Barra de partidos" });
  await expect(
    strip.getByRole("link").filter({ hasText: `${t1.name} vs ${t4.name}` }),
  ).toContainText("En juego");
  await expect(
    strip.getByRole("link").filter({ hasText: `${t2.name} vs ${t3.name}` }),
  ).toHaveCount(0);
});
