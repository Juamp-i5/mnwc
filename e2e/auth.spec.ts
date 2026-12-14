import { expect, test, text, uniqueName } from "./fixtures";
import { saveBar, saveChanges } from "./profile-edit";

test.describe("sin sesión", () => {
  for (const path of ["/perfil", "/equipos", "/equipos/crear", "/torneos/crear"]) {
    test(`${path} lleva a entrar y recuerda el destino`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(
        `/auth/login?next=${encodeURIComponent(path)}`,
      );
    });
  }

  for (const provider of ["Discord", "Google"]) {
    test(`${provider} empieza en Supabase y vuelve al destino`, async ({
      page,
      baseURL,
    }) => {
      // No se llega al proveedor real: usa captcha y bloquea robots.
      await page.route("**/auth/v1/authorize**", (route) =>
        route.fulfill({ body: "proveedor" }),
      );
      await page.goto("/auth/login?next=/equipos");
      await page
        .getByRole("button", { name: `Continuar con ${provider}` })
        .click();
      await page.waitForURL("**/auth/v1/authorize**");

      const params = new URL(page.url()).searchParams;
      expect(params.get("provider")).toBe(provider.toLowerCase());
      expect(params.get("code_challenge_method")).toBe("s256");
      expect(params.get("redirect_to")).toBe(
        `${baseURL}/auth/callback?next=%2Fequipos`,
      );
    });
  }

  test("un destino externo se descarta", async ({ page, baseURL }) => {
    await page.route("**/auth/v1/authorize**", (route) =>
      route.fulfill({ body: "proveedor" }),
    );
    await page.goto(`/auth/login?next=${encodeURIComponent("//evil.test")}`);
    await page.getByRole("button", { name: "Continuar con Discord" }).click();
    await page.waitForURL("**/auth/v1/authorize**");
    expect(new URL(page.url()).searchParams.get("redirect_to")).toBe(
      `${baseURL}/auth/callback?next=%2F`,
    );
  });

  test("un código falso muestra el error", async ({ page }) => {
    await page.goto("/auth/callback?code=falso");
    await expect(
      page.getByRole("heading", { name: "No se pudo entrar" }),
    ).toBeVisible();
  });

  test("el error no repite texto de la URL", async ({ page }) => {
    await page.goto("/auth/error?motivo=hackeado&error=hackeado");
    await expect(page.getByRole("main")).toContainText("No se pudo iniciar");
    await expect(page.getByRole("main")).not.toContainText("hackeado");
  });
});

test("crear el perfil, cambiar el nombre y salir", async ({ newAccount }) => {
  const { page } = await newAccount();
  const username = uniqueName("jug_");
  // En /perfil, el formulario de /perfil/crear sigue en el documento, oculto.
  const field = page.getByLabel("Nombre de usuario").filter({ visible: true });
  const header = page.getByRole("banner");

  const age = page.getByLabel(/Tengo 13 años o más/).filter({ visible: true });

  await page.goto("/equipos");
  await expect(page).toHaveURL("/perfil/crear");

  // Sin confirmar la edad mínima no se crea.
  await field.fill(username);
  await page.getByRole("button", { name: "Crear perfil" }).click();
  await expect(age).toBeFocused();
  await expect(page).toHaveURL("/perfil/crear");
  await expect(page.getByRole("link", { name: "términos del sitio" })).toHaveAttribute(
    "href",
    "/terminos",
  );
  await age.check();

  await field.fill("con espacio");
  await field.press("Enter");
  await expect(text(page, "Usa solo letras sin acentos")).toBeVisible();
  await expect(field).toHaveValue("con espacio");
  await expect(field).toBeFocused();
  // Tras el error, la casilla de edad sigue marcada.
  await expect(age).toBeChecked();

  await field.fill(username);
  await field.press("Enter");
  await expect(page).toHaveURL("/");
  await page.goto("/perfil");
  await expect(header).toContainText(username);

  await field.fill(`${username}x`);
  await saveChanges(page);
  await expect(saveBar(page).getByText("Cambios guardados.")).toBeVisible();
  await expect(header).toContainText(`${username}x`);

  await header.getByRole("button", { name: /Menú de cuenta/ }).click();
  await page.getByRole("menuitem", { name: "Salir" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/auth\/login/);
});

test("el nombre no se repite aunque cambien las mayúsculas", async ({
  newAccount,
  newPlayer,
}) => {
  const { username } = await newPlayer();
  const { page } = await newAccount();
  await page.goto("/perfil/crear");
  await page.getByLabel("Nombre de usuario").filter({ visible: true }).fill(username.toUpperCase());
  await page.getByLabel(/Tengo 13 años o más/).filter({ visible: true }).check();
  await page.getByRole("button", { name: "Crear perfil" }).click();
  await expect(text(page, "Ese nombre ya está en uso.")).toBeVisible();
});

test("el tema se cambia con teclado y se conserva", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cambiar tema" }).press("Enter");
  await page.getByRole("menuitemradio", { name: "Oscuro" }).press("Enter");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("los términos se leen sin sesión y dicen la edad mínima", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Términos" }).click();
  await expect(page).toHaveURL("/terminos");
  await expect(page.getByRole("main")).toContainText("13 años o más");
});
