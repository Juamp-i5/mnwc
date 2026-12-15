import { runInDatabase } from "./database";
import { closeRegistration, type Team } from "./matches";
import { createFullTeam, registerDirectly } from "./registrations";
import { uniqueTag } from "./teams";
import { createDraft, expect, expectStatus, publish, test } from "./tournaments";

function slugOf({ path }: { path: string }) {
  const slug = path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  return slug;
}

/**
 * Mueve al pasado la hora programada del partido listo de ese equipo (null la
 * quita) y, si se pide, también cuándo quedó listo.
 */
async function moveBack(
  tournament: { path: string },
  team: Team,
  times: { scheduled: string | null; ready?: string },
) {
  for (const interval of [times.scheduled ?? "0 hours", times.ready ?? "0 hours"]) {
    expect(interval).toMatch(/^\d+ (hours|days)$/);
  }
  const scheduled = times.scheduled ? `now() - interval '${times.scheduled}'` : "null";
  const ready = times.ready ? `, listo_en = now() - interval '${times.ready}'` : "";
  await runInDatabase(
    `update public.partidos p set programado_en = ${scheduled}${ready}
     from public.etapas e, public.torneos t, public.participantes_etapa pe,
       public.inscripciones i, public.equipos eq
     where e.id = p.etapa_id and t.id = e.torneo_id and t.slug = '${slugOf(tournament)}'
       and p.estado = 'listo'
       and pe.id in (p.participante_a_id, p.participante_b_id)
       and i.id = pe.inscripcion_id and eq.id = i.equipo_id
       and eq.slug = '${slugOf(team)}'`,
  );
}

test("la barra marca en juego los partidos listos de las últimas horas, con o sin hora", async ({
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
  // Que el torneo ya haya empezado: la hora de un partido sin programar es su inicio.
  await runInDatabase(
    `update public.torneos set inicio_en = now() - interval '1 minute'
     where slug = '${slugOf(tournament)}'`,
  );

  // La barra muestra 8: que estos partidos no queden en juego y estorben a
  // otras corridas (el cierre del check-in también los saca a los 15 minutos).
  try {
    const strip = admin.page.getByRole("region", { name: "Barra de partidos" });
    const semi1 = strip.getByRole("link").filter({ hasText: `${t1.name} vs ${t4.name}` });
    const semi2 = strip.getByRole("link").filter({ hasText: `${t2.name} vs ${t3.name}` });

    // Sin calendario: las dos semifinales están listas y en juego.
    await admin.page.goto("/");
    await expect(semi1).toContainText("En juego");
    await expect(semi2).toContainText("En juego");

    // Con tag, la barra muestra solo el tag; el nombre queda al pasar el cursor.
    const tag = `S${uniqueTag()}`;
    await runInDatabase(`update public.equipos set tag = '${tag}' where slug = '${slugOf(t1)}'`);
    await admin.page.goto("/");
    await expect(semi1.getByTitle(t1.name)).toHaveText(new RegExp(`^${tag}`));
    // En la llave del torneo, el tag va antes del nombre.
    await admin.page.goto(tournament.path);
    await expect(
      admin.page
        .getByRole("link", { name: t1.name, exact: true })
        .filter({ hasText: `${tag}${t1.name}` })
        .first(),
    ).toBeVisible();

    // Una estaba programada hace 5 horas pero quedó lista ahora: sigue en juego.
    // La otra quedó lista y programada hace 2 días: ya no sale.
    await moveBack(tournament, t1, { scheduled: "5 hours" });
    await moveBack(tournament, t2, { scheduled: "2 days", ready: "2 days" });

    await admin.page.goto("/");
    await expect(semi1).toContainText("En juego");
    await expect(semi2).toHaveCount(0);

    // El torneo se inició antes de su hora: sin calendario, un partido que quedó
    // listo hace 5 horas se juega desde el inicio del torneo y sigue en juego.
    await moveBack(tournament, t1, { scheduled: null, ready: "5 hours" });
    await admin.page.goto("/");
    await expect(semi1).toContainText("En juego");
  } finally {
    // El tag es único entre equipos activos: que no estorbe a otras corridas.
    await runInDatabase(`update public.equipos set tag = null where slug = '${slugOf(t1)}'`);
    for (const team of [t1, t2]) {
      await moveBack(tournament, team, { scheduled: "2 days", ready: "2 days" });
    }
  }
});
