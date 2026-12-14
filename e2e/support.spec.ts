import { checkAccessibility } from "./accessibility";
import { runInDatabase } from "./database";
import { text, uniqueName } from "./fixtures";
import { expect, test } from "./tournaments";

test("un jugador abre un ticket, un admin responde y lo cierra", async ({
  newAdmin,
  newPlayer,
}) => {
  const admin = await newAdmin();
  const player = await newPlayer();
  const other = await newPlayer();
  const subject = uniqueName("Más formatos ");

  await player.page.goto("/soporte");
  await player.page.getByRole("link", { name: "Abrir ticket" }).click();
  await player.page.getByLabel("Tipo").selectOption({ label: "Reporte" });
  await player.page.getByLabel("Asunto").fill(subject);
  await player.page
    .getByLabel("Mensaje", { exact: true })
    .fill("Nos insultó todo el partido.");
  await player.page.getByLabel("Jugador (opcional)").fill(other.username);
  await player.page.getByRole("button", { name: "Enviar ticket" }).click();
  await expect(
    player.page.getByRole("heading", { level: 1, name: subject }),
  ).toBeVisible();
  await expect(text(player.page, `Reporta a ${other.username}`)).toBeVisible();
  const ticketUrl = player.page.url();

  // El reportado no lo ve.
  await other.page.goto(ticketUrl);
  await expect(text(other.page, "This page could not be found.")).toBeVisible();

  // Un celular guardado en su perfil, para que el admin lo vea.
  await runInDatabase(
    `insert into public.perfiles_privados (perfil_id, celular)
     select id, '+525512345678' from public.perfiles where nombre_usuario = '${player.username}';`,
  );

  // El admin lo ve en su lista y responde.
  await admin.page.goto("/soporte?estado=abierto");
  await admin.page.getByRole("link", { name: new RegExp(subject) }).click();
  // Ve el correo y el celular de quien lo abrió, para responder por fuera si hace falta.
  await expect(
    text(admin.page, `Correo de ${player.username}: ${player.email}`),
  ).toBeVisible();
  await expect(
    text(admin.page, `Celular de ${player.username}: +525512345678`),
  ).toBeVisible();
  await admin.page
    .getByLabel("Mensaje", { exact: true })
    .fill("Gracias, lo revisamos.");
  await admin.page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(text(admin.page, "Mensaje enviado.")).toBeVisible();

  // Al jugador le llega el aviso y ve la respuesta.
  await player.page.goto("/notificaciones");
  await expect(
    text(player.page, `Un admin respondió tu ticket «${subject}».`),
  ).toBeVisible();
  await player.page.goto(ticketUrl);
  await expect(text(player.page, "Gracias, lo revisamos.")).toBeVisible();
  await expect(
    player.page.getByRole("button", { name: "Cerrar ticket" }),
  ).toHaveCount(0);

  // El admin lo cierra y ya no recibe mensajes.
  await admin.page.getByRole("button", { name: "Cerrar ticket" }).click();
  await admin.page
    .getByRole("dialog", { name: "¿Cerrar el ticket?" })
    .getByRole("button", { name: "Cerrar ticket" })
    .click();
  await expect(text(admin.page, "Este ticket está cerrado.")).toBeVisible();
  await player.page.reload();
  await expect(text(player.page, "Este ticket está cerrado.")).toBeVisible();
  await expect(
    player.page.getByRole("button", { name: "Enviar mensaje" }),
  ).toHaveCount(0);
});

test("soporte es accesible", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await checkAccessibility(page, "/soporte");
  await checkAccessibility(page, "/soporte/nuevo");
});

test("reportar una conversación: el admin la lee en el ticket", async ({
  newAdmin,
  newPlayer,
}) => {
  const admin = await newAdmin();
  const ana = await newPlayer();
  const beto = await newPlayer();

  await beto.page.goto(`/jugadores/${ana.username}`);
  await beto.page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(beto.page).toHaveURL(/\/mensajes\/\d+$/);
  const conversation = new URL(beto.page.url()).pathname;
  await beto.page.getByLabel("Mensaje", { exact: true }).fill("Eres malísimo");
  await beto.page.getByRole("button", { name: "Enviar" }).click();
  await expect(
    beto.page.getByRole("region", { name: "Mensajes de la conversación" }),
  ).toContainText("Eres malísimo");

  await ana.page.goto(conversation);
  await ana.page.getByRole("button", { name: "Reportar conversación" }).click();
  const dialog = ana.page.getByRole("dialog", {
    name: "¿Reportar la conversación?",
  });
  await dialog.getByLabel("Qué pasó").fill("Me insulta");
  await dialog.getByRole("button", { name: "Reportar" }).click();
  await expect(
    ana.page.getByRole("heading", {
      level: 1,
      name: "Reporte de conversación",
    }),
  ).toBeVisible();
  await expect(text(ana.page, `Reporta a ${beto.username}`)).toBeVisible();
  // Quien reporta no ve la sección del admin.
  await expect(
    ana.page.getByRole("region", { name: "Conversación reportada" }),
  ).toHaveCount(0);
  const ticketUrl = new URL(ana.page.url()).pathname;

  await admin.page.goto(ticketUrl);
  const reported = admin.page.getByRole("region", {
    name: "Conversación reportada",
  });
  await expect(reported).toContainText(beto.username);
  await expect(reported).toContainText("Eres malísimo");
});
