import { checkAccessibility } from "./accessibility";
import { expect, test, text } from "./fixtures";
import { linkRiotAccount } from "./registrations";
import { createTeam } from "./teams";

test("el jugador muestra sus redes y cualquiera ve su perfil", async ({
  newPlayer,
  page: visitor,
}) => {
  const player = await newPlayer();
  const { page, username } = player;
  const team = await createTeam(page);
  await linkRiotAccount(username);

  await page.goto("/perfil");
  const links = page.getByRole("region", { name: "Redes" });
  await links.getByLabel("Twitch").fill("https://twitch.tv/lobo");
  await links.getByRole("button", { name: "Guardar redes" }).click();
  await expect(
    links.getByText("Escribe solo el usuario de Twitch, sin el enlace."),
  ).toBeVisible();
  await links.getByLabel("Twitch").fill("@lobo_rojo");
  await links.getByLabel("X").fill("lobo.rojo");
  await links.getByRole("button", { name: "Guardar redes" }).click();
  await expect(links.getByText("Redes guardadas.")).toBeVisible();
  await expect(links.getByLabel("Twitch")).toHaveValue("lobo_rojo");

  // Sin sesión, desde el roster del equipo.
  await visitor.goto(team.path);
  await visitor.getByRole("link", { name: username }).click();
  await expect(visitor).toHaveURL(`/jugadores/${username}`);
  await expect(
    visitor.getByRole("heading", { level: 1, name: username }),
  ).toBeVisible();
  await expect(text(visitor, "Prueba#LAN")).toBeVisible();
  await expect(visitor.getByRole("link", { name: /Twitch/ })).toHaveAttribute(
    "href",
    "https://www.twitch.tv/lobo_rojo",
  );
  await expect(visitor.getByRole("link", { name: /X lobo\.rojo/ })).toHaveAttribute(
    "href",
    "https://x.com/lobo.rojo",
  );
  await expect(
    visitor.getByRole("region", { name: "Equipos" }).getByRole("link"),
  ).toContainText([`${team.name}Propietario · Capitán · Titular · Mid`]);
  await expect(
    text(visitor, "Todavía sin podios en torneos terminados."),
  ).toBeVisible();

  // Quitar una red la saca del perfil.
  await links.getByLabel("X").fill("");
  await links.getByRole("button", { name: "Guardar redes" }).click();
  await expect(links.getByText("Redes guardadas.")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("link", { name: /Twitch/ })).toBeVisible();
  await expect(visitor.getByRole("link", { name: /X lobo\.rojo/ })).toBeHidden();

  // Con otras mayúsculas lleva a la dirección del jugador.
  await visitor.goto(`/jugadores/${username.toUpperCase()}`);
  await expect(visitor).toHaveURL(`/jugadores/${username}`);
});

test("un jugador que no existe da 404", async ({ page }) => {
  await page.goto("/jugadores/nadie_existe_x");
  await expect(text(page, "This page could not be found.")).toBeVisible();
});

test("el perfil público es accesible", async ({ newPlayer }) => {
  const { page, username } = await newPlayer();
  await createTeam(page);
  await checkAccessibility(page, `/jugadores/${username}`);
});
