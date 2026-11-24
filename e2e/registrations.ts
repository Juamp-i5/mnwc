import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { runInDatabase } from "./database";
import { expect } from "./fixtures";
import { createTeam, type Player } from "./teams";

// Directo en la base local: pedirle cada cuenta a Riot tardaría minutos.

function checkName(value: string) {
  expect(value).toMatch(/^[\w-]+$/);
  return value;
}

/** Vincula una cuenta de Riot en Oro IV. */
export async function linkRiotAccount(username: string) {
  await runInDatabase(
    `insert into public.cuentas_riot (perfil_id, puuid, nombre_juego, etiqueta,
       region, rango_id, rango_actualizado_en, verificada_en,
       metodo_verificacion, creado_por)
     select id, '${randomUUID()}', 'Prueba', 'LAN', 'LAN', 13, '2026-11-01T18:00Z',
       now(), 'icono', id
     from public.perfiles where nombre_usuario = '${checkName(username)}'`,
  );
}

type Team = { name: string; path: string };

const slugOf = ({ path }: { path: string }) => checkName(path.split("/").pop()!);

/** Agrega a un jugador que ya existe. */
export async function addMember(team: Team, username: string, type: string) {
  await runInDatabase(
    `insert into public.jugadores_equipos
       (equipo_id, perfil_id, tipo, rol_juego, creado_por)
     select e.id, p.id, '${checkName(type)}', 'top', e.creado_por
     from public.equipos e, public.perfiles p
     where e.slug = '${slugOf(team)}'
       and p.nombre_usuario = '${checkName(username)}'`,
  );
}

/** Equipo con 5 titulares que cumplen; el capitán es uno. */
export async function createFullTeam(captain: Player) {
  const team = await createTeam(captain.page);
  await linkRiotAccount(captain.username);
  // Los otros cuatro no necesitan sesión.
  await runInDatabase(
    `with u as (
       insert into auth.users (id, email)
       select id, id || '@prueba.test'
       from (select gen_random_uuid() id from generate_series(1, 4)) n
       returning id
     ), p as (
       insert into public.perfiles (id, nombre_usuario)
       select id, 'tit_' || left(id::text, 8) from u returning id
     ), c as (
       insert into public.cuentas_riot (perfil_id, puuid, nombre_juego, etiqueta,
         region, rango_id, rango_actualizado_en, verificada_en,
         metodo_verificacion, creado_por)
       select id, id::text, 'Prueba', 'LAN', 'LAN', 13, now(), now(), 'icono', id
       from p
     )
     insert into public.jugadores_equipos
       (equipo_id, perfil_id, tipo, rol_juego, creado_por)
     select e.id, p.id, 'titular', 'fill', e.creado_por
     from p, public.equipos e where e.slug = '${slugOf(team)}'`,
  );
  return team;
}

/** Llena un cupo de 4 con equipos sin jugadores. */
export async function fillCapacity(tournament: { path: string }) {
  await runInDatabase(
    `with t as (
       select id, creado_por from public.torneos
       where slug = '${slugOf(tournament)}'
     ), e as (
       insert into public.equipos (nombre, slug, creado_por)
       select 'relleno-' || n, 'relleno-' || n, creado_por
       from t, (select left(gen_random_uuid()::text, 8) n
                from generate_series(1, 4)) r
       returning id, creado_por
     )
     insert into public.inscripciones (torneo_id, equipo_id, capitan_id)
     select t.id, e.id, e.creado_por from t, e`,
  );
}

/** Inscribe como lo haría su capitán, sin pasar por la página. */
export async function registerDirectly(
  team: Team,
  tournament: { path: string },
) {
  await runInDatabase(
    `select set_config('request.jwt.claims',
       json_build_object('sub', creado_por, 'role', 'authenticated')::text, true)
     from public.equipos where slug = '${slugOf(team)}';
     select public.inscribir_equipo(t.id, e.id)
     from public.torneos t, public.equipos e
     where t.slug = '${slugOf(tournament)}' and e.slug = '${slugOf(team)}'`,
  );
}

export async function openRegistration(page: Page, tournamentPath: string) {
  await page.goto(`${tournamentPath}/inscribir`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Inscribir equipo" }),
  ).toBeVisible();
}

/** Desde la página de inscripción. */
export async function register(page: Page, team: Team) {
  await page.getByRole("button", { name: `Inscribir a ${team.name}` }).click();
  await page
    .getByRole("dialog", { name: `¿Inscribir a ${team.name}?` })
    .getByRole("button", { name: "Inscribir equipo" })
    .click();
}

/** Sección de equipos inscritos en la página del torneo. */
export function registeredTeams(page: Page) {
  return page.getByRole("region", { name: /^Equipos inscritos/ });
}

/** Un jugador en la revisión, o un equipo o jugador ya inscrito. */
export function item(page: Page, text: string) {
  return page.getByRole("main").getByRole("listitem").filter({ hasText: text });
}
