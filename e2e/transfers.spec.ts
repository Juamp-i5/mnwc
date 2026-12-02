import { checkAccessibility } from "./accessibility";
import { expect, test } from "./fixtures";
import { createTeam } from "./teams";

test("un equipo anuncia, un jugador publica su ficha y el equipo lo invita", async ({
  newPlayer,
  page: visitor,
}) => {
  const owner = await newPlayer();
  const team = await createTeam(owner.page);
  const player = await newPlayer();

  // El equipo publica su anuncio desde Fichajes.
  await owner.page.goto("/fichajes");
  await owner.page.getByRole("link", { name: "Publicar en fichajes" }).click();
  await expect(owner.page).toHaveURL("/fichajes/publicar");
  const ad = owner.page.getByRole("region", { name: `Busco jugadores: ${team.name}` });
  await ad.getByRole("checkbox", { name: "Jungla" }).check();
  await ad.getByRole("checkbox", { name: "Coach" }).check();
  await ad
    .getByRole("textbox", { name: "Descripción" })
    .fill("Buscamos jungla. Únete: https://discord.gg/ejemplo");
  await ad.getByRole("button", { name: "Publicar anuncio" }).click();
  await expect(ad.getByText("Anuncio publicado.")).toBeVisible();

  // Sin sesión se ve en Fichajes, con el enlace.
  await visitor.goto("/fichajes?rol=jungla");
  const teams = visitor.getByRole("region", { name: "Equipos que buscan" });
  await expect(teams.getByRole("link", { name: team.name })).toBeVisible();
  // Otras pruebas pueden dejar anuncios parecidos: se busca en la tarjeta del equipo.
  const teamCard = teams.getByRole("listitem").filter({ hasText: team.name });
  await expect(teamCard.getByRole("link", { name: /discord\.gg\/ejemplo/ })).toHaveAttribute(
    "href",
    "https://discord.gg/ejemplo",
  );
  await visitor.goto("/fichajes?rol=support");
  await expect(teams.getByRole("link", { name: team.name })).toHaveCount(0);

  // El jugador publica su ficha, también desde Fichajes.
  await player.page.goto("/fichajes/publicar");
  const listing = player.page.getByRole("region", { name: "Busco equipo" });
  await listing.getByRole("combobox", { name: "Rol principal" }).selectOption("jungla");
  await listing.getByRole("combobox", { name: "Segundo rol (opcional)" }).selectOption("top");
  await listing.getByRole("checkbox", { name: "LAN" }).check();
  await listing.getByRole("checkbox", { name: "Noche" }).check();
  await listing.getByRole("button", { name: "Publicar ficha" }).click();
  await expect(listing.getByText("Ficha publicada.")).toBeVisible();

  // El equipo lo encuentra y lo invita con una nota.
  await owner.page.goto("/fichajes?ver=jugadores&rol=jungla");
  const players = owner.page.getByRole("region", { name: "Jugadores que buscan equipo" });
  const card = players.getByRole("listitem").filter({ hasText: player.username });
  await expect(card).toContainText("1. Jungla");
  await expect(card).toContainText("2. Top");
  await card.getByText(`Invitar a ${player.username}`).click();
  await card.getByRole("combobox", { name: "Tipo" }).selectOption("titular");
  await card.getByRole("combobox", { name: "Rol de juego" }).selectOption("jungla");
  await card.getByRole("textbox", { name: "Nota (opcional)" }).fill("Vimos tu ficha, ¿te unes?");
  await card.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(card.getByText(`Invitaste a ${player.username}.`)).toBeVisible();

  await player.page.goto("/equipos");
  await expect(player.page.getByRole("main")).toContainText("«Vimos tu ficha, ¿te unes?»");
});

test("fichajes es accesible", async ({ page }) => {
  await checkAccessibility(page, "/fichajes");
  await page.setViewportSize({ width: 1280, height: 720 });
  await checkAccessibility(page, "/fichajes?ver=jugadores");
});

test("publicar en fichajes es accesible", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await createTeam(page);
  await checkAccessibility(page, "/fichajes/publicar");
});
