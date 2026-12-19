import { checkAccessibility } from "./accessibility";
import { expect, test } from "./fixtures";
import { createTeam } from "./teams";
import { pick } from "./pick";
import { chooseOption, iconSelect } from "./icon-select";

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
  // «Ver detalles» abre un modal con el equipo, sin salir de Fichajes.
  await teamCard.getByRole("button", { name: `Ver detalles de ${team.name}` }).click();
  const teamDetails = visitor.getByRole("dialog", { name: "Detalles del equipo" });
  await expect(teamDetails.getByRole("heading", { name: "Roster (1)" })).toBeVisible();
  await expect(teamDetails).toContainText(owner.username);
  await expect(teamDetails.getByRole("link", { name: "Ver página del equipo" })).toHaveAttribute(
    "href",
    team.path,
  );
  await teamDetails.getByRole("button", { name: "Cerrar" }).click();
  await expect(teamDetails).toBeHidden();
  await expect(visitor).toHaveURL(/\/fichajes/);

  await visitor.goto("/fichajes?rol=support");
  await expect(teams.getByRole("link", { name: team.name })).toHaveCount(0);

  // El jugador publica su ficha desde la sección de jugadores, con su propio botón.
  await player.page.goto("/fichajes?ver=jugadores");
  await expect(player.page.getByRole("link", { name: "Crear anuncio" })).toHaveCount(0);
  await player.page.getByRole("link", { name: "Publicar mi ficha" }).click();
  await expect(player.page).toHaveURL("/fichajes/ficha");
  const listing = player.page.getByRole("region", { name: "Busco equipo" });
  await chooseOption(listing, "Rol principal", "Jungla");
  await chooseOption(listing, "Segundo rol (opcional)", "Top");
  await pick(listing, "Servidores donde juegas", "LAN");
  await pick(listing, "Disponibilidad", "Noche");
  await listing.getByRole("button", { name: "Publicar ficha" }).click();
  await expect(listing.getByText("Ficha publicada.")).toBeVisible();
  // Tras guardar, los roles siguen siendo los guardados.
  await expect(iconSelect(listing, "Rol principal")).toContainText("Jungla");
  await expect(iconSelect(listing, "Segundo rol (opcional)")).toContainText("Top");

  // Sin sesión, sus detalles muestran sus roles y cuándo juega.
  await visitor.goto("/fichajes?ver=jugadores&rol=jungla");
  await visitor
    .getByRole("button", { name: `Ver detalles de ${player.username}` })
    .click();
  const playerDetails = visitor.getByRole("dialog", { name: "Detalles del jugador" });
  // Cada rol con su ícono, en orden.
  await expect(playerDetails).toContainText(/Roles\s*Jungla\s*Top/);
  await expect(playerDetails).toContainText("Noche");
  await expect(playerDetails).toContainText("Sin cuenta de Riot vinculada.");
  await visitor.keyboard.press("Escape");
  await expect(playerDetails).toBeHidden();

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
  await expect(iconSelect(dialog, "Rol de juego")).toContainText("Jungla");
  await dialog.getByRole("combobox", { name: "Tipo" }).selectOption("titular");
  await dialog.getByRole("textbox", { name: "Nota (opcional)" }).fill("Vimos tu ficha, ¿te unes?");
  await dialog.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByText(`Invitaste a ${player.username}.`)).toBeVisible();

  await player.page.goto("/equipos");
  await expect(player.page.getByRole("main")).toContainText("«Vimos tu ficha, ¿te unes?»");
});

test("un jugador se postula a un rol del anuncio y el equipo lo acepta", async ({
  newPlayer,
}) => {
  const owner = await newPlayer();
  const team = await createTeam(owner.page);
  const player = await newPlayer();

  await owner.page.goto("/fichajes/anuncio");
  const ad = owner.page.getByRole("region", { name: `Busco jugadores: ${team.name}` });
  await pick(ad, "Roles que buscan", "Jungla");
  await pick(ad, "Roles que buscan", "Coach");
  await ad.getByRole("textbox", { name: "Descripción" }).fill("Buscamos jungla y coach.");
  await ad.getByRole("button", { name: "Publicar anuncio" }).click();
  await expect(ad.getByText("Anuncio publicado.")).toBeVisible();

  // El propietario no se postula a su propio equipo.
  await owner.page.goto("/fichajes?rol=jungla");
  const ownTeams = owner.page.getByRole("region", { name: "Equipos que buscan" });
  const ownCard = ownTeams.getByRole("listitem").filter({ hasText: team.name }).first();
  await expect(ownCard.getByRole("button", { name: /^Postularme/ })).toHaveCount(0);

  // El jugador se postula como Jungla, con una nota.
  await player.page.goto("/fichajes?rol=jungla");
  const teams = player.page.getByRole("region", { name: "Equipos que buscan" });
  const card = teams.getByRole("listitem").filter({ hasText: team.name }).first();
  const apply = `Postularme a ${team.name} como Jungla`;
  await card.getByRole("button", { name: apply }).click();
  const dialog = player.page.getByRole("dialog", { name: apply });
  await dialog
    .getByRole("textbox", { name: "Nota para el equipo (opcional)" })
    .fill("Main jungla, juego de noche.");
  await dialog.getByRole("button", { name: "Enviar postulación" }).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByText("Te postulaste a este rol.")).toBeVisible();
  await expect(
    card.getByRole("button", { name: `Postularme a ${team.name} como Coach` }),
  ).toHaveCount(0);

  // Mis equipos la muestra pendiente.
  await player.page.goto("/equipos");
  const mine = player.page.getByRole("region", { name: "Tus postulaciones" });
  await expect(mine).toContainText(`${team.name} · Jungla · esperando respuesta`);

  // Al propietario le llega el aviso, que lo lleva a Editar equipo.
  await owner.page.goto("/notificaciones");
  await owner.page
    .getByRole("button", { name: `${player.username} se postuló a ${team.name} como Jungla.` })
    .click();
  await expect(owner.page).toHaveURL(`${team.path}/editar`);
  const applications = owner.page.getByRole("region", { name: "Postulaciones" });
  await expect(applications).toContainText("Main jungla, juego de noche.");
  await expect(iconSelect(applications, "Rol de juego")).toContainText("Jungla");
  await applications.getByRole("combobox", { name: "Tipo" }).selectOption("suplente");
  await applications.getByRole("button", { name: `Aceptar a ${player.username}` }).click();
  await expect(applications).toBeHidden();
  await expect(owner.page.getByRole("region", { name: "Miembros" })).toContainText(
    player.username,
  );

  // El jugador ya está en el equipo, como suplente de jungla.
  await player.page.goto("/equipos");
  await expect(player.page.getByRole("region", { name: "Tus postulaciones" })).toBeHidden();
  await expect(player.page.getByRole("region", { name: "Equipos" })).toContainText(team.name);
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
