import { checkAccessibility } from "./accessibility";
import { expect, test } from "./fixtures";
import { createTeam } from "./teams";
import { pick, unpick } from "./pick";

test("un equipo anuncia, un jugador publica su ficha y el equipo lo invita", async ({
  newPlayer,
  page: visitor,
}) => {
  const owner = await newPlayer();
  const team = await createTeam(owner.page);
  const player = await newPlayer();

  // El equipo publica su anuncio desde Fichajes.
  await owner.page.goto("/fichajes");
  await owner.page.getByRole("link", { name: "Crear anuncio" }).click();
  await expect(owner.page).toHaveURL("/fichajes/anuncio");
  const ad = owner.page.getByRole("region", { name: `Busco jugadores: ${team.name}` });
  await pick(ad, "Roles que buscan", "Jungla");
  await pick(ad, "Roles que buscan", "Coach");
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

  // El jugador publica su ficha desde la sección de jugadores, con su propio botón.
  await player.page.goto("/fichajes?ver=jugadores");
  await expect(player.page.getByRole("link", { name: "Crear anuncio" })).toHaveCount(0);
  await player.page.getByRole("link", { name: "Publicar mi ficha" }).click();
  await expect(player.page).toHaveURL("/fichajes/ficha");
  const listing = player.page.getByRole("region", { name: "Busco equipo" });
  await listing.getByRole("combobox", { name: "Rol principal" }).selectOption("jungla");
  await listing.getByRole("combobox", { name: "Segundo rol (opcional)" }).selectOption("top");
  await pick(listing, "Servidores donde juegas", "LAN");
  await pick(listing, "Disponibilidad", "Noche");
  await listing.getByRole("button", { name: "Publicar ficha" }).click();
  await expect(listing.getByText("Ficha publicada.")).toBeVisible();

  // El equipo lo encuentra y lo invita con una nota.
  await owner.page.goto("/fichajes?ver=jugadores&rol=jungla");
  const players = owner.page.getByRole("region", { name: "Jugadores que buscan equipo" });
  // La tarjeta es la primera; sus roles también son elementos de lista.
  const card = players.getByRole("listitem").filter({ hasText: player.username }).first();
  await expect(card).toContainText("1. Jungla");
  await expect(card).toContainText("2. Top");
  // Cada rol de la ficha tiene su «Invitar», con ese rol ya elegido.
  const invite = `Invitar a ${player.username} como Jungla`;
  await card.getByRole("button", { name: invite }).click();
  const dialog = owner.page.getByRole("dialog", { name: invite });
  await expect(dialog.getByRole("combobox", { name: "Rol de juego" })).toHaveValue("jungla");
  await dialog.getByRole("combobox", { name: "Tipo" }).selectOption("titular");
  await dialog.getByRole("textbox", { name: "Nota (opcional)" }).fill("Vimos tu ficha, ¿te unes?");
  await dialog.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(dialog).toBeHidden();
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
  await checkAccessibility(page, "/fichajes/anuncio");
  await checkAccessibility(page, "/fichajes/ficha");
});
