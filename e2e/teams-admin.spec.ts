import AxeBuilder from "@axe-core/playwright";
import { type Page } from "@playwright/test";
import { expect, test, text } from "./fixtures";
import { createTeam, invite, openEdit, type Player } from "./teams";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const png = { name: "logo.png", mimeType: "image/png", buffer: PNG };

/** Equipo con su propietario en Editar equipo y un suplente en la página del equipo. */
async function teamOfTwo(newPlayer: () => Promise<Player>) {
  const captain = await newPlayer();
  const member = await newPlayer();
  const team = await createTeam(captain.page);
  await invite(captain.page, member.username);
  await expect(text(captain.page, "Invitaste a")).toBeVisible();
  await member.page.goto("/equipos");
  await member.page.getByRole("button", { name: /^Aceptar/ }).click();
  await expect(text(member.page, "Te invitaron")).toBeHidden();
  await captain.page.goto(`${team.path}/editar`);
  await member.page.goto(team.path);
  return { captain, member, team };
}

/** Su fila en la tabla del roster, que ve cualquiera. */
function row(page: Page, username: string) {
  return page
    .getByRole("region", { name: "Roster" })
    .getByRole("row")
    .filter({ hasText: username });
}

/** Sus herramientas en «Miembros», que solo ven el propietario y los managers. */
function tools(page: Page, username: string) {
  return page
    .getByRole("region", { name: "Miembros" })
    .getByRole("listitem")
    .filter({ hasText: username });
}

async function openTools(page: Page, username: string) {
  await tools(page, username).getByText(`Administrar a ${username}`).click();
}

test("cambiar el rol de un jugador", async ({ newPlayer }) => {
  const { captain, member } = await teamOfTwo(newPlayer);
  const memberRow = tools(captain.page, member.username);
  await openTools(captain.page, member.username);

  await expect(memberRow.getByLabel("Tipo")).toHaveValue("suplente");
  await expect(memberRow.getByLabel("Rol de juego")).toHaveValue("top");
  await memberRow.getByLabel("Tipo").selectOption("titular");
  await memberRow.getByLabel("Rol de juego").selectOption("adc");
  await memberRow.getByRole("button", { name: "Guardar rol" }).click();

  await expect(memberRow.getByText("Rol actualizado.")).toBeVisible();
  await expect(memberRow.getByText("Titular · ADC")).toBeVisible();
  await expect(memberRow.getByLabel("Rol de juego")).toHaveValue("adc");

  await member.page.reload();
  await expect(row(member.page, member.username)).toContainText(/ADC\s*Titular/);
});

test("retirar pide confirmar y se puede cancelar", async ({ newPlayer }) => {
  const { captain, member } = await teamOfTwo(newPlayer);
  const { page } = captain;
  const open = page.getByRole("button", { name: `Retirar a ${member.username}` });
  const dialog = page.getByRole("dialog", { name: "¿Retirar del equipo?" });
  await openTools(page, member.username);

  await open.click();
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(tools(page, member.username)).toBeVisible();

  await open.click();
  await dialog.getByRole("button", { name: "Retirar" }).click();
  await expect(tools(page, member.username)).toBeHidden();

  await member.page.goto("/equipos");
  await expect(text(member.page, "Todavía no tienes equipos.")).toBeVisible();
});

test("salir del equipo", async ({ newPlayer }) => {
  const { captain, member, team } = await teamOfTwo(newPlayer);
  await expect(
    captain.page.getByRole("button", { name: "Salir del equipo" }),
  ).toBeHidden();

  await member.page.getByRole("button", { name: "Salir del equipo" }).click();
  await member.page
    .getByRole("dialog")
    .getByRole("button", { name: "Salir del equipo" })
    .click();
  await expect(member.page).toHaveURL("/equipos");
  await expect(text(member.page, "Todavía no tienes equipos.")).toBeVisible();

  await captain.page.goto(team.path);
  await expect(row(captain.page, captain.username)).toBeVisible();
  await expect(row(captain.page, member.username)).toBeHidden();
});

test("nombrar manager y pasar la propiedad", async ({ newPlayer }) => {
  const { captain, member } = await teamOfTwo(newPlayer);
  await openTools(captain.page, member.username);
  await tools(captain.page, member.username)
    .getByRole("button", { name: "Hacer manager" })
    .click();
  await expect(tools(captain.page, member.username)).toContainText("Manager");

  // El manager administra, pero no al propietario ni el equipo entero.
  await member.page.reload();
  await openEdit(member.page);
  await expect(
    member.page.getByRole("region", { name: "Invitar a un jugador" }),
  ).toBeVisible();
  await expect(text(member.page, `Administrar a ${captain.username}`)).toHaveCount(0);
  await expect(
    member.page.getByRole("button", { name: "Disolver equipo" }),
  ).toHaveCount(0);

  await captain.page.reload();
  await openTools(captain.page, member.username);
  await captain.page
    .getByRole("button", { name: `Pasar la propiedad a ${member.username}` })
    .click();
  await captain.page
    .getByRole("dialog")
    .getByRole("button", { name: "Pasar la propiedad" })
    .click();

  // Ya sin cargo, Editar equipo lo regresa a la página del equipo.
  await expect(captain.page).toHaveURL(/\/equipos\/[^/]+$/);
  await expect(row(captain.page, member.username)).toContainText("Propietario");
  await expect(text(captain.page, "Ajustes del equipo")).toBeHidden();
  await expect(
    captain.page.getByRole("button", { name: "Salir del equipo" }),
  ).toBeVisible();

  await member.page.reload();
  await expect(
    member.page.getByRole("button", { name: "Disolver equipo" }),
  ).toBeVisible();
});

test("disolver exige escribir el nombre", async ({ newPlayer }) => {
  const { captain, member, team } = await teamOfTwo(newPlayer);
  const { page } = captain;
  await page.getByRole("button", { name: "Disolver equipo" }).click();
  const dialog = page.getByRole("dialog", { name: "¿Disolver el equipo?" });
  const field = dialog.getByLabel("Escribe el nombre del equipo");

  await field.fill("otro nombre");
  await dialog.getByRole("button", { name: "Disolver" }).click();
  await expect(dialog.getByText("El nombre no coincide.")).toBeVisible();

  await field.fill(team.name);
  await dialog.getByRole("button", { name: "Disolver" }).click();
  await expect(page).toHaveURL("/equipos");

  await member.page.reload();
  await expect(text(member.page, "Equipo disuelto")).toBeVisible();
  await expect(text(member.page, "Roster")).toBeHidden();
});

test("subir, cambiar y quitar el logo borra el archivo anterior", async ({
  newPlayer,
  request,
}) => {
  const { page } = await newPlayer();
  const { name } = await createTeam(page);
  await openEdit(page);
  const logo = page.getByRole("img", { name: `Logo de ${name}` });
  const field = page.getByLabel("Logo");
  const exists = async (url: string) =>
    (await request.get(`${url}?nocache=${Date.now()}`)).ok();

  await field.setInputFiles(png);
  await page.getByRole("button", { name: "Subir logo" }).click();
  await expect(text(page, "Logo actualizado.")).toBeVisible();
  await expect(logo).toBeVisible();
  const first = (await logo.getAttribute("src"))!;
  // Visible no es descargada: hay que esperar a que cargue.
  await expect(logo).toHaveJSProperty("naturalWidth", 1);

  await field.setInputFiles(png);
  await page.getByRole("button", { name: "Cambiar logo" }).click();
  await expect(logo).not.toHaveAttribute("src", first);
  const second = (await logo.getAttribute("src"))!;
  expect(await exists(second)).toBe(true);
  expect(await exists(first)).toBe(false);

  await page.getByRole("button", { name: "Quitar logo" }).click();
  await expect(text(page, "Logo quitado.")).toBeVisible();
  await expect(logo).toBeHidden();
  expect(await exists(second)).toBe(false);
});

test("el logo rechaza SVG, más de 1 MB y vacío", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await createTeam(page);
  await openEdit(page);
  const submit = page.getByRole("button", { name: "Subir logo" });

  await submit.click();
  await expect(text(page, "Elige una imagen.")).toBeVisible();

  const svg = { ...png, name: "x.svg", mimeType: "image/svg+xml" };
  await page.getByLabel("Logo").setInputFiles(svg);
  await submit.click();
  await expect(text(page, "Usa una imagen PNG, JPEG o WebP.")).toBeVisible();

  const large = { ...png, buffer: Buffer.alloc(1_048_577) };
  await page.getByLabel("Logo").setInputFiles(large);
  await submit.click();
  await expect(text(page, "debe pesar 1 MB o menos")).toBeVisible();
});

test("quien no administra no lo hace aunque tenga los formularios", async ({
  newPlayer,
}) => {
  const { captain, member, team } = await teamOfTwo(newPlayer);
  const { page } = captain;
  const denied = "No tienes permiso para hacer esto.";
  await expect(text(member.page, "Ajustes del equipo")).toBeHidden();
  await expect(text(member.page, /^Administrar a/)).toHaveCount(0);

  // Los formularios del capitán, enviados con la sesión del suplente.
  async function useMemberSession() {
    await captain.context.clearCookies();
    await captain.context.addCookies(await member.context.cookies());
  }
  const captainCookies = await captain.context.cookies();
  async function reopenAsCaptain() {
    await captain.context.clearCookies();
    await captain.context.addCookies(captainCookies);
    await page.goto(`${team.path}/editar`);
  }

  await openTools(page, member.username);
  await useMemberSession();
  await tools(page, member.username).getByLabel("Tipo").selectOption("titular");
  await tools(page, member.username)
    .getByRole("button", { name: "Guardar rol" })
    .click();
  await expect(text(page, denied)).toBeVisible();

  await reopenAsCaptain();
  await openTools(page, member.username);
  await useMemberSession();
  await page
    .getByRole("button", { name: `Pasar la propiedad a ${member.username}` })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Pasar la propiedad" })
    .click();
  await expect(text(page, denied)).toBeVisible();

  await reopenAsCaptain();
  await useMemberSession();
  await page.getByRole("button", { name: "Disolver equipo" }).click();
  await page.getByLabel("Escribe el nombre del equipo").fill(team.name);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Disolver" })
    .click();
  await expect(text(page, denied)).toBeVisible();

  await reopenAsCaptain();
  await useMemberSession();
  await page.getByLabel("Logo").setInputFiles(png);
  await page.getByRole("button", { name: "Subir logo" }).click();
  await expect(text(page, "No se pudo subir la imagen")).toBeVisible();

  await reopenAsCaptain();
  await expect(tools(page, captain.username)).toContainText("Capitán");
  await expect(tools(page, member.username)).toContainText("Suplente · Top");
  await expect(page.getByRole("img", { name: /^Logo de/ })).toHaveCount(0);
});

test("las herramientas abiertas son accesibles", async ({ newPlayer }) => {
  const { captain, member } = await teamOfTwo(newPlayer);
  const { page } = captain;
  await openTools(page, captain.username);
  await openTools(page, member.username);

  const violations = async () =>
    (await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [
      id,
      nodes.map((node) => node.html),
    ]);
  expect(await violations()).toEqual([]);

  await page.setViewportSize({ width: 320, height: 700 });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Disolver equipo" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await violations()).toEqual([]);
});
