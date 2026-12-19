import { checkAccessibility } from "./accessibility";
import { expect, test, text } from "./fixtures";
import { linkRiotAccount } from "./registrations";
import { pick } from "./pick";
import { chooseOption } from "./icon-select";

test("un jugador publica, otro se postula y al aceptarlo ven su contacto", async ({
  newPlayer,
  page: visitor,
}) => {
  const host = await newPlayer();
  const guest = await newPlayer();
  await linkRiotAccount(host.username);
  await linkRiotAccount(guest.username);

  // Publica su anuncio.
  // Se publica desde el botón del buscador.
  await host.page.goto("/duo");
  await host.page.getByRole("link", { name: "Publicar anuncio" }).click();
  await expect(host.page).toHaveURL("/duo/publicar");
  const mine = host.page.getByRole("region", { name: "Tu anuncio" });
  await chooseOption(mine, "Tu rol", "ADC");
  await pick(mine, "Roles que buscas en tu duo", "Support");
  await mine.getByRole("checkbox", { name: "Tengo micrófono" }).check();
  await mine
    .getByRole("textbox", { name: "Nota (opcional)" })
    .fill("Juego de noche");
  await mine.getByRole("button", { name: "Publicar anuncio" }).click();
  await expect(
    mine.getByText("Anuncio publicado. Vence en 7 días."),
  ).toBeVisible();

  // Sin sesión se ve con los filtros.
  await visitor.goto("/duo?busca=support");
  const ads = visitor.getByRole("region", { name: "Buscan duo" });
  const card = ads.getByRole("row").filter({ hasText: host.username });
  await expect(card).toContainText("Prueba#LAN");
  await expect(card.getByRole("img", { name: "Con micrófono" })).toBeVisible();
  await expect(card).toContainText("Juego de noche");
  await visitor.goto("/duo?busca=top");
  await expect(ads.getByRole("link", { name: host.username })).toHaveCount(0);

  // El otro se postula.
  await guest.page.goto("/duo?busca=support");
  const hostCard = guest.page
    .getByRole("region", { name: "Buscan duo" })
    .getByRole("row")
    .filter({ hasText: host.username });
  await hostCard.getByRole("button", { name: `Postularme con ${host.username}` }).click();
  const apply = guest.page.getByRole("dialog", { name: `Postularte con ${host.username}` });
  await apply.getByRole("textbox", { name: "Nota (opcional)" }).fill("Soy support");
  await apply.getByRole("button", { name: "Enviar postulación" }).click();
  await expect(apply).toBeHidden();
  await expect(hostCard).toContainText("Tu postulación: Pendiente");

  // Quien publicó la acepta y ve su contacto.
  await host.page.goto("/duo/publicar");
  await expect(mine).toContainText("«Soy support»");
  await mine
    .getByRole("button", { name: `Aceptar a ${guest.username}` })
    .click();
  await expect(mine).toContainText(`Contacto de ${guest.username}`);
  await expect(
    mine.getByRole("button", { name: "Copiar el Riot ID Prueba#LAN" }),
  ).toBeVisible();

  // Al postulante le llega el aviso y ve el contacto de quien publicó.
  await guest.page.goto("/notificaciones");
  await expect(
    text(
      guest.page,
      `${host.username} aceptó tu postulación de duo. Ya puedes ver su contacto.`,
    ),
  ).toBeVisible();
  await guest.page.goto("/duo");
  await expect(
    guest.page.getByRole("region", { name: "Tus postulaciones" }),
  ).toContainText(`Contacto de ${host.username}`);
});

test("el buscador de duo es accesible", async ({ page }) => {
  await checkAccessibility(page, "/duo");
});

test("publicar en duo es accesible", async ({ newPlayer }) => {
  const { page } = await newPlayer();
  await checkAccessibility(page, "/duo/publicar");
});
