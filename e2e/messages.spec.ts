import { checkAccessibility } from "./accessibility";
import { expect, test, text } from "./fixtures";
import { saveBar, saveChanges } from "./profile-edit";
import { createTeam, invite } from "./teams";

test("dos jugadores se escriben y uno bloquea al otro", async ({ newPlayer }) => {
  const ana = await newPlayer();
  const beto = await newPlayer();

  await ana.page.goto(`/jugadores/${beto.username}`);
  await ana.page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(ana.page).toHaveURL(/\/mensajes\/\d+$/);
  const conversation = ana.page.url();
  await ana.page.getByLabel("Mensaje", { exact: true }).fill("¿Duo esta noche?");
  await ana.page.getByRole("button", { name: "Enviar" }).click();
  const anaMessages = ana.page.getByRole("region", { name: "Mensajes de la conversación" });
  await expect(anaMessages).toContainText("¿Duo esta noche?");

  // A Beto le aparece sin leer en el encabezado.
  await beto.page.goto("/");
  await expect(beto.page.getByRole("link", { name: "Mensajes, 1 sin leer" })).toBeVisible();
  await beto.page.getByRole("link", { name: "Mensajes, 1 sin leer" }).click();
  await beto.page.getByRole("navigation", { name: "Conversaciones" })
    .getByRole("link", { name: new RegExp(ana.username) })
    .click();
  const betoMessages = beto.page.getByRole("region", { name: "Mensajes de la conversación" });
  await expect(betoMessages).toContainText("¿Duo esta noche?");
  await beto.page.getByLabel("Mensaje", { exact: true }).fill("Va, a las 9");
  await beto.page.getByRole("button", { name: "Enviar" }).click();
  await expect(betoMessages).toContainText("Va, a las 9");
  await expect(beto.page.getByRole("link", { name: "Mensajes", exact: true })).toBeVisible();

  // Ana ve la respuesta sin recargar: la conversación se actualiza sola.
  await expect(anaMessages).toContainText("Va, a las 9", { timeout: 15_000 });

  // Beto la bloquea y ya no se pueden escribir.
  await beto.page.getByRole("button", { name: `Bloquear a ${ana.username}` }).click();
  await beto.page
    .getByRole("dialog", { name: `¿Bloquear a ${ana.username}?` })
    .getByRole("button", { name: "Bloquear" })
    .click();
  await expect(text(beto.page, `Bloqueaste a ${ana.username}.`, { exact: false })).toBeVisible();
  await ana.page.goto(conversation);
  await ana.page.getByLabel("Mensaje", { exact: true }).fill("¿Hola?");
  await ana.page.getByRole("button", { name: "Enviar" }).click();
  await expect(text(ana.page, "No puedes escribirle a este jugador.")).toBeVisible();
});

test("el equipo tiene su chat", async ({ newPlayer }) => {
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

  await member.page.goto(team.path);
  await member.page.getByRole("button", { name: "Chat del equipo" }).click();
  await expect(member.page).toHaveURL(/\/mensajes\/\d+$/);
  const chat = member.page.url();
  await member.page.getByLabel("Mensaje", { exact: true }).fill("Entreno a las 8");
  await member.page.getByRole("button", { name: "Enviar" }).click();

  await owner.page.goto(chat);
  await expect(
    owner.page.getByRole("region", { name: "Mensajes de la conversación" }),
  ).toContainText("Entreno a las 8");

  // Quien no es del equipo no lo ve ni tiene el botón.
  await outsider.page.goto(chat);
  await expect(text(outsider.page, "This page could not be found.")).toBeVisible();
  await outsider.page.goto(team.path);
  await expect(outsider.page.getByRole("button", { name: "Chat del equipo" })).toHaveCount(0);
});

test("mensajes es accesible", async ({ newPlayer }) => {
  const ana = await newPlayer();
  const beto = await newPlayer();
  await checkAccessibility(ana.page, "/mensajes");
  // Sin conversaciones: cómo empezar, sin los dos paneles vacíos.
  await expect(ana.page.getByRole("heading", { name: "Todavía no tienes conversaciones" })).toBeVisible();
  await expect(ana.page.getByRole("navigation", { name: "Conversaciones" })).toHaveCount(0);
  await expect(ana.page.getByRole("link", { name: "Mis equipos" })).toHaveAttribute("href", "/equipos");
  await expect(ana.page.getByRole("link", { name: "Buscar jugadores" })).toHaveAttribute(
    "href",
    "/fichajes?ver=jugadores",
  );
  await ana.page.setViewportSize({ width: 1280, height: 800 });
  await ana.page.goto(`/jugadores/${beto.username}`);
  await ana.page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(ana.page).toHaveURL(/\/mensajes\/\d+$/);
  await checkAccessibility(ana.page, new URL(ana.page.url()).pathname);
  // Con una conversación, la bandeja ya muestra la lista.
  await ana.page.goto("/mensajes");
  await expect(ana.page.getByRole("navigation", { name: "Conversaciones" })).toBeVisible();
});

test("quien elige solo relaciones no recibe mensajes de desconocidos", async ({ newPlayer }) => {
  const ana = await newPlayer();
  const beto = await newPlayer();

  await beto.page.goto("/perfil");
  const option = beto.page.getByLabel("Quién te puede escribir");
  // Hasta que la página esté lista, la barra no ve el cambio: se reintenta.
  await expect(async () => {
    await option.selectOption("todos");
    await option.selectOption("relacionados");
    await expect(saveBar(beto.page).getByRole("button", { name: "Guardar cambios" })).toBeVisible({
      timeout: 1000,
    });
  }).toPass();
  await saveChanges(beto.page);
  await expect(saveBar(beto.page).getByText("Cambios guardados.")).toBeVisible();

  await ana.page.goto(`/jugadores/${beto.username}`);
  await ana.page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(
    text(ana.page, "Este jugador solo recibe mensajes de quienes tienen relación con él."),
  ).toBeVisible();
  await expect(ana.page).toHaveURL(`/jugadores/${beto.username}`);
});
