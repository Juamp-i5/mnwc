import { checkAccessibility } from "./accessibility";
import { expect, test, text } from "./fixtures";
import { createTeam, invite } from "./teams";

const DAY_MS = 86_400_000;

test("el equipo agenda un evento y sus miembros lo ven en su calendario", async ({
  newPlayer,
}) => {
  const owner = await newPlayer();
  const member = await newPlayer();
  const outsider = await newPlayer();
  const team = await createTeam(owner.page);

  await invite(owner.page, member.username);
  await expect(text(owner.page, `Invitaste a ${member.username}.`)).toBeVisible();
  await member.page.goto("/equipos");
  await member.page
    .getByRole("button", { name: `Aceptar la invitación de ${team.name}` })
    .click();
  await expect(text(member.page, team.name)).toBeVisible();

  // Mañana a las 18:00 en la zona del navegador de las pruebas.
  const day = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);
  await owner.page.goto(team.path);
  await owner.page.getByRole("link", { name: "Calendario del equipo" }).click();
  const form = owner.page.getByRole("region", { name: "Agregar evento" });
  await form.getByLabel("Título").fill("Revisión de VODs");
  await form.getByLabel("Inicio").fill(`${day}T18:00`);
  await form.getByLabel("Duración").selectOption({ label: "2 horas" });
  await form.getByRole("button", { name: "Agregar evento" }).click();
  await expect(form.getByText("Evento agregado.")).toBeVisible();

  // La semana del evento, aunque mañana ya sea la semana siguiente.
  await member.page.goto(`/calendario?semana=${day}`);
  const event = member.page
    .getByRole("listitem")
    .filter({ hasText: "Revisión de VODs" })
    .last();
  await expect(event).toContainText("18:00–20:00 · Evento");
  // Un miembro sin cargo ve el evento pero no lo administra.
  await member.page.goto(`${team.path}/calendario?semana=${day}`);
  await expect(text(member.page, "Revisión de VODs")).toBeVisible();
  await expect(member.page.getByRole("region", { name: "Agregar evento" })).toHaveCount(0);

  // Para quien no es del equipo, el calendario no existe.
  await outsider.page.goto(`${team.path}/calendario`);
  await expect(text(outsider.page, "This page could not be found.")).toBeVisible();

  // El propietario lo borra.
  await owner.page.goto(`${team.path}/calendario?semana=${day}`);
  await owner.page.getByRole("button", { name: "Borrar Revisión de VODs" }).click();
  await owner.page
    .getByRole("dialog", { name: "¿Borrar el evento?" })
    .getByRole("button", { name: "Borrar" })
    .click();
  await expect(
    owner.page.getByRole("region", { name: "Eventos de esta semana" }),
  ).toContainText("No hay eventos esta semana.");
});

test("el calendario es accesible", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  const team = await createTeam(page);
  await checkAccessibility(page, "/calendario");
  await checkAccessibility(page, `${team.path}/calendario`);
});
