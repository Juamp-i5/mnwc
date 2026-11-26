import { type Page } from "@playwright/test";
import { runInDatabase } from "./database";
import { expect } from "./fixtures";

export type Team = { name: string; path: string };

export async function closeRegistration({ path }: { path: string }) {
  const slug = path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  await runInDatabase(
    `update public.torneos set inscripcion_cierra_en = now() - interval '1 minute'
     where slug = '${slug}'`,
  );
}

/** Abre el partido de esos dos equipos desde la llave. */
export async function openMatch(page: Page, tournamentPath: string, a: Team, b: Team) {
  await page.goto(tournamentPath);
  await page.getByRole("link", { name: `Ver partido: ${a.name} contra ${b.name}` }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: `${a.name} contra ${b.name}` }),
  ).toBeVisible();
}

export async function report(page: Page, winner: Team, score: string) {
  const form = page.getByRole("region", { name: "Reportar resultado" });
  await form.getByLabel("Ganador", { exact: true }).selectOption({ label: winner.name });
  await form.getByLabel("Marcador del ganador").selectOption(score);
  await form.getByRole("button", { name: "Enviar resultado" }).click();
}

export function expectMatchState(page: Page, state: string) {
  return expect(page.getByRole("main").getByText(state, { exact: true })).toBeVisible();
}

/**
 * Juega directo en la base los partidos listos de una etapa, ronda tras ronda,
 * como lo harían sus dos capitanes: gana la mejor semilla, sin perder juegos.
 */
export async function playStageDirectly({ path }: { path: string }, stage: number) {
  const slug = path.split("/").pop()!;
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  expect(Number.isInteger(stage)).toBe(true);
  await runInDatabase(
    `do $$
     declare
       v_partido public.partidos;
       v_ganador bigint;
       v_capitan uuid;
       v_mayoria smallint;
     begin
       loop
         select p.* into v_partido
         from public.partidos p
         join public.etapas e on e.id = p.etapa_id
         join public.torneos t on t.id = e.torneo_id
         where t.slug = '${slug}' and e.numero = ${stage} and p.estado = 'listo'
         order by p.id limit 1;
         exit when not found;

         select pe.id into v_ganador from public.participantes_etapa pe
         where pe.id in (v_partido.participante_a_id, v_partido.participante_b_id)
         order by pe.semilla limit 1;
         v_mayoria := v_partido.mejor_de / 2 + 1;
         for v_capitan in
           select privado.capitan_de(i.equipo_id)
           from public.participantes_etapa pe
           join public.inscripciones i on i.id = pe.inscripcion_id
           where pe.id in (v_partido.participante_a_id, v_partido.participante_b_id)
         loop
           perform set_config('request.jwt.claims',
             json_build_object('sub', v_capitan, 'role', 'authenticated')::text, true);
           perform public.reportar_resultado(v_partido.id, v_ganador,
             case when v_ganador = v_partido.participante_a_id then v_mayoria else 0 end::smallint,
             case when v_ganador = v_partido.participante_a_id then 0 else v_mayoria end::smallint,
             false);
         end loop;
       end loop;
     end $$`,
  );
}
