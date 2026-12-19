import { runInDatabase } from "./database";
import { expect, test, text, uniqueName } from "./fixtures";
import { expectUnread } from "./notifications";
import { createTeam, invite, inviteSection, openEdit } from "./teams";
import { pickDay } from "./dates";
import { chooseOption } from "./icon-select";

const INVITED = "Te invitaron a un equipo";

test("invitar, avisar y aceptar", async ({ newPlayer, page: visitor }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const team = await createTeam(captain.page);

  await guest.page.goto("/");
  await expectUnread(guest.page, 0);

  await invite(captain.page, guest.username.toUpperCase());
  await expect(
    text(captain.page, `Invitaste a ${guest.username}.`),
  ).toBeVisible();
  await expect(
    captain.page.getByRole("heading", { name: "Invitaciones pendientes" }),
  ).toBeVisible();

  await guest.page.goto("/");
  await expectUnread(guest.page, 1);
  await guest.page.getByRole("banner").getByRole("link", { name: "Equipos" }).click();
  await expect(text(guest.page, INVITED)).toBeVisible();
  await guest.page
    .getByRole("button", { name: `Aceptar la invitación de ${team.name}` })
    .click();
  await expect(text(guest.page, INVITED)).toBeHidden();
  await expectUnread(guest.page, 0);

  // La página del equipo es pública y no muestra herramientas del capitán.
  await visitor.goto(team.path);
  await expect(visitor.getByRole("main")).toContainText(guest.username);
  await expect(
    visitor.getByRole("region", { name: "Roster" }).getByRole("row").filter({ hasText: guest.username }),
  ).toContainText(/Top\s*Suplente/);
  await expect(text(visitor, "Invitar a un jugador")).toBeHidden();
});

test("invitar con enlace: entran sin asignar hasta que los asignan", async ({
  newPlayer,
}) => {
  const captain = await newPlayer();
  const first = await newPlayer();
  const second = await newPlayer();
  const late = await newPlayer();
  const team = await createTeam(captain.page);
  await openEdit(captain.page);

  const section = captain.page.getByRole("region", { name: "Invitar con enlace" });
  // Se elige cuándo caduca; por defecto, en 7 días.
  await expect(section.getByLabel("Caduca")).toHaveValue("7");
  await section.getByLabel("Caduca").selectOption({ label: "Sin caducidad" });
  await section.getByRole("button", { name: "Crear enlace" }).click();
  const field = section.getByLabel("Enlace de invitación", { exact: true });
  await expect(field).toHaveValue(/\/invitacion\/[0-9a-f]{32}$/);
  const link = new URL(await field.inputValue()).pathname;
  await expect(section).toContainText("Sin caducidad · 0 de 20 entradas");

  // El mismo enlace sirve para los dos.
  for (const guest of [first, second]) {
    await guest.page.goto(link);
    await expect(guest.page.getByRole("heading", { name: team.name })).toBeVisible();
    await guest.page.getByRole("button", { name: `Unirme a ${team.name}` }).click();
    await expect(guest.page).toHaveURL(new RegExp(`${team.path}$`));
    const row = guest.page.getByRole("row").filter({ hasText: guest.username });
    await expect(row).toContainText("Sin asignar");
  }

  await first.page.goto(link);
  await expect(text(first.page, "Ya estás en este equipo.")).toBeVisible();

  // Cuenta las entradas.
  await captain.page.reload();
  await expect(section).toContainText("Sin caducidad · 2 de 20 entradas");

  // El propietario lo ve en el roster y le da su lugar en Editar equipo.
  await captain.page.goto(team.path);
  await expect(
    text(captain.page, "2 miembros entraron por el enlace y están sin asignar."),
  ).toBeVisible();
  await openEdit(captain.page);
  const tools = captain.page
    .getByRole("region", { name: "Miembros" })
    .getByRole("listitem")
    .filter({ hasText: first.username });
  await tools.getByText(`Administrar a ${first.username}`).click();
  await tools.getByLabel("Tipo").selectOption("titular");
  await chooseOption(tools, "Rol de juego", "Jungla");
  await tools.getByRole("button", { name: "Guardar rol" }).click();
  await expect(tools).toContainText("Titular · Jungla");
  await first.page.goto(team.path);
  await expect(
    first.page.getByRole("row").filter({ hasText: first.username }),
  ).toContainText(/Jungla\s*Titular/);

  // Un enlace nuevo, que caduca en 1 día, apaga el anterior.
  await section.getByRole("button", { name: "Crear enlace nuevo" }).click();
  const dialog = captain.page.getByRole("dialog");
  await dialog.getByLabel("Caduca").selectOption({ label: "En 1 día" });
  await dialog.getByRole("button", { name: "Crear enlace nuevo" }).click();
  await expect(field).not.toHaveValue(new RegExp(`${link}$`));
  await expect(section).toContainText("Caduca:");
  await expect(section).toContainText("0 de 20 entradas");
  await late.page.goto(link);
  await expect(text(late.page, "Este enlace ya no sirve")).toBeVisible();
  await expect(late.page.getByRole("button", { name: /^Unirme/ })).toHaveCount(0);

  // Pasa el día: Editar equipo dice que caducó y ya no ofrece copiarlo.
  await runInDatabase(
    `update public.enlaces_invitacion_equipos l
     set creado_en = now() - interval '2 days', caduca_en = now() - interval '1 day'
     from public.equipos e
     where e.id = l.equipo_id and e.slug = '${team.path.split("/").pop()}'
       and l.desactivado_en is null;`,
  );
  await captain.page.reload();
  await expect(section).toContainText("Este enlace caducó. Crea uno nuevo para seguir invitando.");
  await expect(section.getByLabel("Enlace de invitación", { exact: true })).toHaveCount(0);
  await expect(section.getByRole("button", { name: "Desactivar enlace" })).toHaveCount(0);
});

test("contrato al fichar: público y, si sale antes, queda registrado", async ({
  newPlayer,
  page: visitor,
}) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const team = await createTeam(captain.page);
  await openEdit(captain.page);

  const section = inviteSection(captain.page);
  await section.getByLabel("Nombre de usuario exacto").fill(guest.username);
  await section.getByLabel("Tipo").selectOption("suplente");
  await chooseOption(section, "Rol de juego", "Top");
  await pickDay(section, "Hasta el día", `${new Date().getFullYear() + 3}-12-31`);
  await section.getByLabel("O por torneos").fill("2");
  await section.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(
    text(captain.page, "Elige un contrato por fecha o por torneos, no los dos."),
  ).toBeVisible();
  await section.getByRole("button", { name: "Quitar hasta el día" }).click();
  await section.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(text(captain.page, `Invitaste a ${guest.username}.`)).toBeVisible();
  await expect(section).toContainText("Contrato por 2 torneos");

  // El jugador ve el contrato antes de aceptar.
  await guest.page.goto("/equipos");
  await expect(text(guest.page, "Contrato por 2 torneos.")).toBeVisible();
  await guest.page
    .getByRole("button", { name: `Aceptar la invitación de ${team.name}` })
    .click();
  await expect(text(guest.page, "Contrato por 2 torneos.")).toBeHidden();

  // Es público: en el roster y en su perfil.
  await visitor.goto(team.path);
  await expect(
    visitor.getByRole("row").filter({ hasText: guest.username }),
  ).toContainText("0 de 2 torneos");
  await visitor.goto(`/jugadores/${guest.username}`);
  await expect(visitor.getByRole("region", { name: "Equipos" })).toContainText(
    "Contrato: 0 de 2 torneos",
  );

  // Puede salir, pero queda registrado.
  await guest.page.goto(team.path);
  await guest.page.getByRole("button", { name: "Salir del equipo" }).click();
  await guest.page.getByRole("dialog").getByRole("button", { name: "Salir del equipo" }).click();
  await expect(guest.page).toHaveURL("/equipos");
  await visitor.reload();
  const past = visitor.getByRole("region", { name: "Contratos anteriores" });
  await expect(past).toContainText(team.name);
  await expect(past).toContainText("contrato por 2 torneos");
  await expect(past).toContainText("Salió antes de terminar su contrato");
});

test("rechazar no agrega al equipo", async ({ newPlayer }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  const team = await createTeam(captain.page);
  await invite(captain.page, guest.username);
  await expect(text(captain.page, "Invitaste a")).toBeVisible();

  await guest.page.goto("/equipos");
  await guest.page
    .getByRole("button", { name: `Rechazar la invitación de ${team.name}` })
    .click();
  await expect(text(guest.page, INVITED)).toBeHidden();

  await captain.page.reload();
  await expect(captain.page.getByRole("main")).toContainText(captain.username);
  await expect(captain.page.getByRole("main")).not.toContainText(
    guest.username,
  );
});

test("cancelar quita el aviso", async ({ newPlayer }) => {
  const captain = await newPlayer();
  const guest = await newPlayer();
  await createTeam(captain.page);
  await invite(captain.page, guest.username);

  await captain.page
    .getByRole("button", { name: `Cancelar la invitación a ${guest.username}` })
    .click();
  await expect(
    captain.page.getByRole("heading", { name: "Invitaciones pendientes" }),
  ).toBeHidden();

  await guest.page.goto("/");
  await expectUnread(guest.page, 0);
});

test("un error conserva lo escrito y el foco", async ({ newPlayer }) => {
  const { page, username } = await newPlayer();
  await createTeam(page);
  await openEdit(page);
  const field = page.getByLabel("Nombre de usuario exacto");

  // El guion bajo no es comodín: jugX no debe encontrar a jug_.
  const wildcard = username.replace(/.$/, "_");
  await field.fill(wildcard);
  await inviteSection(page).getByLabel("Tipo").selectOption("staff");
  await field.press("Enter");
  await expect(
    text(page, "No existe un jugador con ese nombre."),
  ).toBeVisible();
  await expect(field).toHaveValue(wildcard);
  await expect(field).toBeFocused();
  await expect(inviteSection(page).getByLabel("Tipo")).toHaveValue("staff");

  await field.fill(username);
  await field.press("Enter");
  await expect(text(page, "El jugador ya está en el equipo.")).toBeVisible();
});

test("un titular necesita rol de juego", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(uniqueName("Equipo "));
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByRole("main")).toContainText("Elige un rol de juego.");
});

test("el nombre de equipo no se repite y el slug sí se resuelve", async ({
  newPlayer,
}) => {
  const { page } = await newPlayer();
  const { name, path } = await createTeam(page);

  await page.goto("/equipos/crear");
  await page.getByLabel("Nombre del equipo").fill(name.toUpperCase());
  await chooseOption(page, "Rol de juego", "Mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(
    text(page, "Ya existe un equipo con ese nombre."),
  ).toBeVisible();

  const similar = await createTeam(page, name.replace("Equipo", "Équipo"));
  expect(similar.path).toMatch(new RegExp(`^${path}-[0-9a-f]{4}$`));
});

test("quien no es capitán no invita aunque tenga el formulario", async ({
  newPlayer,
}) => {
  const captain = await newPlayer();
  const other = await newPlayer();
  const team = await createTeam(captain.page);

  await other.page.goto(team.path);
  await expect(other.page.getByRole("main")).toContainText(captain.username);
  await expect(text(other.page, "Invitar a un jugador")).toBeHidden();

  // El formulario del capitán, enviado con la sesión de otra persona.
  await openEdit(captain.page);
  await captain.context.clearCookies();
  await captain.context.addCookies(await other.context.cookies());
  await invite(captain.page, other.username);
  await expect(
    text(captain.page, "No tienes permiso para hacer esto."),
  ).toBeVisible();
});

test("un nombre con HTML se muestra como texto", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await createTeam(page, `<img src=x> ${uniqueName("")}`);
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
});
