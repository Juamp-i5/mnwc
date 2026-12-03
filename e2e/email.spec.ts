import { expect, test, text, uniqueName } from "./fixtures";
import { loginLink } from "./mail";

const SENT = "Si hay una cuenta con ese correo, te enviamos un enlace para entrar.";

test("entra con un enlace al correo de su cuenta y lo ve en su perfil", async ({
  newPlayer,
  page,
}) => {
  const player = await newPlayer();

  // Es privado: no sale en su perfil público.
  await page.goto(`/jugadores/${player.username}`);
  await expect(page.getByRole("main")).not.toContainText(player.email);

  await player.page.goto("/perfil");
  await expect(
    player.page.getByRole("region", { name: "Correo electrónico" }),
  ).toContainText(player.email);

  // Sin sesión, en otro navegador.
  await page.goto("/auth/login");
  await page.getByLabel("Correo").fill(player.email);
  await page.getByRole("button", { name: "Enviarme un enlace" }).click();
  await expect(text(page, SENT)).toBeVisible();

  await page.goto(await loginLink(player.email));
  await expect(page).toHaveURL("/perfil");
  await expect(page.getByRole("heading", { level: 1, name: "Editar perfil" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Correo electrónico" })).toContainText(
    player.email,
  );
});

test("un correo sin cuenta recibe el mismo mensaje", async ({ page }) => {
  await page.goto("/auth/login");
  await page.getByLabel("Correo").fill(`${uniqueName("nadie")}@prueba.test`);
  await page.getByRole("button", { name: "Enviarme un enlace" }).click();
  await expect(text(page, SENT)).toBeVisible();
});
