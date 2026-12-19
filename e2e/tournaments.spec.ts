import { checkAccessibility } from "./accessibility";
import {
  createDraft,
  detail,
  expect,
  expectStatus,
  fillTournament,
  inDays,
  publish,
  test,
} from "./tournaments";
import { text } from "./fixtures";
import { dayButton, shownDay, timeSelect } from "./dates";

const NOT_FOUND = "This page could not be found.";

test("un admin crea, edita, publica y cancela un torneo", async ({
  newAdmin,
  page: visitor,
}) => {
  const { page } = await newAdmin();
  await page.goto("/torneos");
  await page.getByRole("link", { name: "Crear torneo" }).click();
  const name = await fillTournament(page);
  await page.getByLabel("Descripción").fill("Reglas:\nla primera");
  await page.getByLabel("Formato").selectOption("suizo");
  await page.getByLabel("Horario").selectOption("flexible");
  // Solo ligas, sin divisiones: «desde Oro» es Oro IV.
  await page.getByLabel("Rango mínimo").click();
  await page.getByRole("option", { name: "Oro", exact: true }).click();
  await page.getByLabel("Bolsa (USD)").fill("50.5");
  await page.getByRole("button", { name: "Guardar borrador" }).click();

  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const path = new URL(page.url()).pathname;
  await expectStatus(page, "Borrador");
  await expect(detail(page, "Formato")).toHaveText("Suizo");
  await expect(detail(page, "Horario")).toHaveText("Flexible");
  await expect(detail(page, "Rango")).toHaveText("Oro IV o más");
  await expect(detail(page, "Equipos")).toHaveText("De 4 a 16");
  await expect(detail(page, "Inscripción")).toHaveText("Gratis");
  await expect(detail(page, "Bolsa")).toContainText(/USD\s50\.50/);
  await expect(detail(page, "Bolsa")).toContainText(/1\.º lugar: 100\s%/);
  await expect(detail(page, "Empieza")).toContainText(
    "18:00 GMT-6",
  );
  await expect(text(page, "la primera")).toBeVisible();

  // Nadie más lo ve todavía.
  await visitor.goto(path);
  await expect(text(visitor, NOT_FOUND)).toBeVisible();

  await page.getByRole("link", { name: "Editar" }).click();
  await expect(page.getByLabel("Formato")).toHaveValue("suizo");
  await expect(page.getByLabel("Horario")).toHaveValue("flexible");
  await expect(page.getByLabel("Bolsa (USD)")).toHaveValue("50.50");
  await expect(dayButton(page, "Cierra la inscripción")).toContainText(
    shownDay(inDays(3).slice(0, 10)),
  );
  await expect(timeSelect(page, "Cierra la inscripción")).toHaveValue("18:00");
  await expect(page.getByLabel("Descripción")).toHaveValue(
    "Reglas:\nla primera",
  );
  await page.getByLabel("Nombre").fill(`${name} B`);
  await page.getByLabel("Cupo de equipos").fill("8");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).toHaveURL(path);
  await expect(detail(page, "Equipos")).toHaveText("De 4 a 8");
  await expect(detail(page, "Rango")).toHaveText("Oro IV o más");

  await publish(page);
  await expectStatus(page, "Inscripciones abiertas");
  await expect(page.getByRole("button", { name: "Publicar" })).toBeHidden();

  await visitor.goto("/");
  await visitor
    .getByRole("banner")
    .getByRole("link", { name: "Torneos" })
    .click();
  // El inicio también destaca un torneo junto al menú.
  await expect(visitor).toHaveURL("/torneos");
  await visitor.getByRole("link", { name: `${name} B` }).click();
  await expect(
    visitor.getByRole("heading", { level: 1, name: `${name} B` }),
  ).toBeVisible();
  await expectStatus(visitor, "Inscripciones abiertas");
  await expect(text(visitor, "Administrar")).toBeHidden();

  await page.getByRole("button", { name: "Cancelar torneo" }).click();
  const dialog = page.getByRole("dialog", { name: "¿Cancelar el torneo?" });
  await dialog.getByLabel("Motivo").fill("   ");
  await dialog.getByRole("button", { name: "Cancelar torneo" }).click();
  await expect(dialog.getByText("Escribe el motivo.")).toBeVisible();
  await dialog.getByLabel("Motivo").fill("Sin sede");
  await dialog.getByRole("button", { name: "Cancelar torneo" }).click();
  await expectStatus(page, "Cancelado");
  await expect(text(page, "Administrar")).toBeHidden();

  await visitor.reload();
  await expectStatus(visitor, "Cancelado");
  await expect(text(visitor, "Sin sede")).toBeHidden();
});

test("el formulario conserva lo escrito y explica el error", async ({
  newAdmin,
}) => {
  const { page } = await newAdmin();
  await page.goto("/torneos/crear");
  const name = await fillTournament(page);
  await page.getByLabel("Cuota por equipo").fill("10");
  await page.getByLabel("Bolsa (USD)").fill("111.99");
  await page.getByLabel("Formato").selectOption("grupos");
  await page.getByRole("button", { name: "Guardar borrador" }).click();

  await expect(
    text(page, "La bolsa fija debe ser al menos el 70 %"),
  ).toBeVisible();
  await expect(page.getByLabel("Nombre")).toHaveValue(name);
  await expect(page.getByLabel("Formato")).toHaveValue("grupos");
  await expect(page.getByLabel("Bolsa (USD)")).toHaveValue("111.99");
});

test("un torneo con cuota se guarda pero no se publica", async ({
  newAdmin,
}) => {
  const { page } = await newAdmin();
  await page.goto("/torneos/crear");
  const name = await fillTournament(page);
  await page.getByLabel("Cuota por equipo").fill("10");
  await page.getByLabel("Tipo de bolsa").selectOption("variable");
  await page.getByLabel("Porcentaje de las inscripciones").fill("80");
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(detail(page, "Inscripción")).toHaveText(
    /^USD\s10\.00 por equipo$/,
  );
  await expect(detail(page, "Bolsa")).toContainText(
    /80\s% de las inscripciones/,
  );

  await publish(page);
  await expect(
    text(page, "Todavía no se pueden publicar torneos con cuota."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Volver" }).click();
  await expectStatus(page, "Borrador");

  // Editar parte de la bolsa variable guardada.
  await page.getByRole("link", { name: "Editar" }).click();
  await expect(
    page.getByLabel("Porcentaje de las inscripciones"),
  ).toHaveValue("80.00");
});

test("después de crear, el formulario empieza vacío", async ({ newAdmin }) => {
  const { page } = await newAdmin();
  await page.goto("/torneos");
  await page.getByRole("link", { name: "Crear torneo" }).click();
  const name = await fillTournament(page);
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page
    .getByRole("banner")
    .getByRole("link", { name: "Torneos" })
    .click();
  await page.getByRole("link", { name: "Crear torneo" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Crear torneo" }),
  ).toBeVisible();
  await expect(page.getByLabel("Nombre")).toHaveValue("");
});

test("dos torneos con el mismo nombre tienen rutas distintas", async ({
  newAdmin,
}) => {
  const { page } = await newAdmin();
  const first = await createDraft(page);
  await page.goto("/torneos/crear");
  await fillTournament(page, first.name);
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: first.name }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(first.path);
});

test("los filtros muestran solo lo que corresponde", async ({
  newAdmin,
  page: visitor,
}) => {
  const { page } = await newAdmin();
  const { name } = await createDraft(page);
  await publish(page);
  await expectStatus(page, "Inscripciones abiertas");
  const link = visitor.getByRole("link", { name });

  await visitor.goto("/torneos");
  await expect(link).toBeVisible();
  await expect(text(visitor, "Borradores")).toBeHidden();

  // Se aplica al cambiar, sin botón, y el foco sigue en el filtro.
  await expect(visitor.getByRole("button", { name: "Filtrar" })).toHaveCount(0);
  await visitor.getByLabel("Formato").selectOption("round_robin");
  await expect(visitor).toHaveURL(/formato=round_robin/);
  await expect(link).toBeHidden();
  await expect(visitor.getByLabel("Formato")).toHaveValue("round_robin");
  await expect(visitor.getByLabel("Formato")).toBeFocused();

  await visitor.getByLabel("Formato").selectOption("eliminacion_directa");
  await expect(link).toBeVisible();

  await visitor.getByLabel("Estado").selectOption("terminados");
  await expect(
    visitor.getByRole("heading", { name: "Terminados" }),
  ).toBeVisible();
  await expect(link).toBeHidden();

  // Un filtro desconocido se ignora.
  await visitor.goto("/torneos?estado=x&formato=toString");
  await expect(link).toBeVisible();
});

test("quien no es admin no administra aunque tenga los formularios", async ({
  newAdmin,
  newPlayer,
}) => {
  const admin = await newAdmin();
  const player = await newPlayer();
  const { path } = await createDraft(admin.page);
  const denied = text(admin.page, "No tienes permiso para hacer esto.");

  await player.page.goto("/torneos");
  await expect(
    player.page.getByRole("heading", { level: 2 }),
  ).toHaveText("Próximos y en curso");
  for (const hidden of ["/torneos/crear", path, `${path}/editar`]) {
    await player.page.goto(hidden);
    await expect(text(player.page, NOT_FOUND)).toBeVisible();
  }

  // Los formularios del admin, enviados con la sesión del jugador.
  const adminCookies = await admin.context.cookies();
  async function useSession(
    cookies: Awaited<ReturnType<typeof admin.context.cookies>>,
  ) {
    await admin.context.clearCookies();
    await admin.context.addCookies(cookies);
  }
  const playerCookies = await player.context.cookies();

  await useSession(playerCookies);
  await publish(admin.page);
  await expect(denied).toBeVisible();

  await useSession(adminCookies);
  await admin.page.goto(path);
  await admin.page.getByRole("button", { name: "Cancelar torneo" }).click();
  await admin.page.getByLabel("Motivo").fill("Robo");
  await useSession(playerCookies);
  await admin.page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancelar torneo" })
    .click();
  await expect(denied).toBeVisible();

  await useSession(adminCookies);
  await admin.page.goto(`${path}/editar`);
  await admin.page.getByLabel("Nombre").fill("Robado");
  await useSession(playerCookies);
  await admin.page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(denied).toBeVisible();

  await useSession(adminCookies);
  await admin.page.goto("/torneos/crear");
  await fillTournament(admin.page, "Robado");
  await useSession(playerCookies);
  await admin.page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(denied).toBeVisible();

  await useSession(adminCookies);
  await admin.page.goto(path);
  await expectStatus(admin.page, "Borrador");
  await expect(text(admin.page, "Robado")).toBeHidden();
});

test("la vista previa del formato sigue al cupo y a las fases", async ({
  newAdmin,
}) => {
  const { page } = await newAdmin();
  await page.goto("/torneos/crear");
  const preview = page.getByRole("figure");
  await page.getByLabel("Cupo de equipos").fill("8");
  await expect(preview).toContainText("8 equipos · 3 rondas");
  // Los campos de grupos solo aparecen con grupos.
  await expect(page.getByLabel("Equipos por grupo")).toBeHidden();

  await page.getByLabel("Formato").selectOption("grupos");
  await expect(
    page.getByRole("listitem").filter({ hasText: "Fase 2" }),
  ).toContainText("Eliminación directa");
  await page.getByLabel("Equipos por grupo").fill("4");
  await page.getByLabel("Pasan por grupo").fill("2");
  await expect(preview).toContainText("2 grupos · pasan 2 por grupo");
  await expect(preview.getByRole("listitem").filter({ hasText: /^P1:/ })).toContainText(
    "1.º del Grupo A2.º del Grupo B",
  );

  // Con la llave completa no hay play-ins, y lo explica.
  await page.getByLabel("Formato").selectOption("play_ins");
  await expect(preview).toContainText("la llave queda completa y no hay play-ins");
});

test("las páginas de torneos son accesibles", async ({ newAdmin }) => {
  const { page } = await newAdmin();
  const { path } = await createDraft(page);
  for (const url of ["/torneos", "/torneos/crear", path, `${path}/editar`]) {
    await checkAccessibility(page, url);
    await page.setViewportSize({ width: 1280, height: 720 });
  }
});

test("cada quien ve la hora del torneo en su zona horaria", async ({
  browser,
  newAdmin,
}) => {
  const { page } = await newAdmin();
  const { path } = await createDraft(page);
  await publish(page);
  // El admin la capturó a las 18:00 en el centro de México (UTC-6).
  await expect(detail(page, "Empieza")).toContainText("18:00 GMT-6");

  const tokyo = await browser.newContext({ timezoneId: "Asia/Tokyo" });
  const visitor = await tokyo.newPage();
  await visitor.goto(path);
  // En Tokio (UTC+9) son las 09:00 del día siguiente.
  await expect(detail(visitor, "Empieza")).toContainText("09:00 GMT+9");
  await tokyo.close();
});
