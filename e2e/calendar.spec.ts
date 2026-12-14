import { checkAccessibility } from "./accessibility";
import { expect, test, text } from "./fixtures";
import { createTeam, invite } from "./teams";
import { dayButton, pickDateTime, shownDay, timeSelect } from "./dates";

const DAY_MS = 86_400_000;

test("el equipo agenda y cambia un evento y sus miembros lo ven en su calendario", async ({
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
  await pickDateTime(form, "Inicio", `${day}T18:00`);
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

  // El propietario lo cambia y los miembros ven el cambio.
  await owner.page.goto(`${team.path}/calendario?semana=${day}`);
  await owner.page.getByRole("button", { name: "Editar Revisión de VODs" }).click();
  const edit = owner.page.getByRole("dialog", { name: "Editar evento" });
  await expect(dayButton(edit, "Inicio")).toContainText(shownDay(day));
  await expect(timeSelect(edit, "Inicio")).toHaveValue("18:00");
  await edit.getByLabel("Título").fill("Revisión de rotaciones");
  // Esc cierra el calendario, no el diálogo con lo ya escrito.
  await dayButton(edit, "Inicio").click();
  await expect(owner.page.getByRole("dialog", { name: "Elegir día" })).toBeVisible();
  await owner.page.keyboard.press("Escape");
  await expect(owner.page.getByRole("dialog", { name: "Elegir día" })).toBeHidden();
  await expect(edit).toBeVisible();
  await expect(edit.getByLabel("Título")).toHaveValue("Revisión de rotaciones");
  await timeSelect(edit, "Inicio").selectOption("19:00");
  await edit.getByLabel("Duración").selectOption({ label: "1 hora" });
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(edit).toBeHidden();
  await member.page.goto(`/calendario?semana=${day}`);
  await expect(
    member.page.getByRole("listitem").filter({ hasText: "Revisión de rotaciones" }).last(),
  ).toContainText("19:00–20:00 · Evento");

  // El propietario lo borra.
  await owner.page.getByRole("button", { name: "Borrar Revisión de rotaciones" }).click();
  await owner.page
    .getByRole("dialog", { name: "¿Borrar el evento?" })
    .getByRole("button", { name: "Borrar" })
    .click();
  await expect(
    owner.page.getByRole("region", { name: "Eventos de esta semana" }),
  ).toContainText("No hay eventos esta semana.");
});

test("cada jugador marca su disponibilidad y su equipo la ve", async ({ newPlayer }) => {
  const owner = await newPlayer();
  const member = await newPlayer();
  const team = await createTeam(owner.page);
  await invite(owner.page, member.username);
  await expect(text(owner.page, `Invitaste a ${member.username}.`)).toBeVisible();
  await member.page.goto("/equipos");
  await member.page
    .getByRole("button", { name: `Aceptar la invitación de ${team.name}` })
    .click();
  await expect(text(member.page, team.name)).toBeVisible();

  const day = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);
  await member.page.goto(`/calendario?semana=${day}`);
  const form = member.page.getByRole("region", { name: "Marcar disponibilidad" });
  await pickDateTime(form, "Desde", `${day}T19:00`);
  await form.getByLabel("Durante").selectOption({ label: "3 horas" });
  await form.getByLabel("Estado").selectOption({ label: "Disponible" });
  await form.getByRole("button", { name: "Guardar disponibilidad" }).click();
  await expect(form.getByText("Disponibilidad guardada.")).toBeVisible();

  // Un bloque que se encima no se guarda. Al guardar, el formulario se vació.
  await pickDateTime(form, "Desde", `${day}T21:00`);
  await form.getByLabel("Estado").selectOption({ label: "Ocupado" });
  await form.getByRole("button", { name: "Guardar disponibilidad" }).click();
  await expect(form.getByText("Ya marcaste parte de ese horario.", { exact: false })).toBeVisible();

  // El propietario la ve en el calendario del equipo.
  await owner.page.goto(`${team.path}/calendario?semana=${day}`);
  const row = owner.page
    .getByRole("region", { name: "Disponibilidad del equipo" })
    .getByRole("row", { name: new RegExp(member.username) });
  await expect(row).toContainText("19:00–22:00");
});

test("el calendario es accesible", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  const team = await createTeam(page);
  await checkAccessibility(page, "/calendario");
  await checkAccessibility(page, `${team.path}/calendario`);
});
