import { checkAccessibility } from "./accessibility";
import { expect, test, text } from "./fixtures";
import { linkRiotAccount } from "./registrations";
import { addSocial } from "./social";
import { createTeam } from "./teams";
import { pick, unpick } from "./pick";
import { dayButton, pickDay, shownDay } from "./dates";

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
  const twitch = await addSocial(links, "Twitch");
  await twitch.fill("https://twitch.tv/lobo");
  await links.getByRole("button", { name: "Guardar redes" }).click();
  await expect(
    links.getByText("Escribe solo el usuario de Twitch, sin el enlace."),
  ).toBeVisible();
  await twitch.fill("@lobo_rojo");
  await (await addSocial(links, "X")).fill("lobo.rojo");
  // Una red sin página de perfil se copia al picarle.
  await (await addSocial(links, "WeChat")).fill("lobo_cn");
  await links.getByRole("button", { name: "Guardar redes" }).click();
  await expect(links.getByText("Redes guardadas.")).toBeVisible();
  await expect(links.getByLabel("Twitch", { exact: true })).toHaveValue("lobo_rojo");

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
  // El banner: su equipo principal y, sin ficha de fichajes, el rol de ese equipo.
  const facts = visitor.getByRole("list", { name: "Datos del jugador" });
  await expect(facts).toContainText(team.name);
  await expect(facts).toContainText("Mid");
  await expect(
    text(visitor, "Todavía sin podios en torneos terminados."),
  ).toBeVisible();

  await expect(
    visitor.getByRole("button", { name: "Copiar el WeChat lobo_cn" }),
  ).toBeVisible();

  // Quitar una red la saca del perfil. Se recarga antes para que «Redes
  // guardadas.» no siga ahí del guardado anterior: si no, el visitante podría
  // recargar antes de que este guardado termine.
  await page.reload();
  await links.getByRole("button", { name: "Quitar X" }).click();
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

test("tu perfil se abre como lo ven los demás y desde ahí se edita", async ({
  newPlayer,
}) => {
  const { page, username } = await newPlayer();
  await page.goto("/");
  await page.getByRole("banner").getByRole("button", { name: /Menú de cuenta/ }).click();
  await page.getByRole("menuitem", { name: "Mi perfil" }).click();
  await expect(page).toHaveURL(`/jugadores/${username}`);
  await expect(page.getByRole("heading", { level: 1, name: username })).toBeVisible();

  await page.getByRole("link", { name: "Editar perfil" }).click();
  await expect(page).toHaveURL("/perfil");
  const links = page.getByRole("region", { name: "Redes" });
  await (await addSocial(links, "Kick")).fill("mi_canal");
  await links.getByRole("button", { name: "Guardar redes" }).click();
  await expect(links.getByText("Redes guardadas.")).toBeVisible();

  await page.getByRole("link", { name: "Ver mi perfil" }).click();
  await expect(page).toHaveURL(`/jugadores/${username}`);
  await expect(page.getByRole("link", { name: /Kick/ })).toHaveAttribute(
    "href",
    "https://kick.com/mi_canal",
  );
});

test("en el perfil de otro no aparece editar", async ({ newPlayer }) => {
  const one = await newPlayer();
  const other = await newPlayer();
  await other.page.goto(`/jugadores/${one.username}`);
  await expect(
    other.page.getByRole("heading", { level: 1, name: one.username }),
  ).toBeVisible();
  await expect(other.page.getByRole("link", { name: "Editar perfil" })).toHaveCount(0);
});

test("datos y foto: los públicos se ven y los privados no", async ({
  newPlayer,
  page: visitor,
}) => {
  const { page, username } = await newPlayer();
  await page.goto("/perfil");
  const data = page.getByRole("region", { name: "Datos" });
  await data.getByLabel("Nacionalidad").selectOption("MX");
  await data.getByLabel("Servidor principal").selectOption("LAN");
  await pick(data, "Idiomas", "Español");
  await pick(data, "Idiomas", "Inglés");
  await pick(data, "Idiomas", "Portugués");
  await pickDay(data, "Fecha de nacimiento", "2008-05-20");
  await data.getByLabel("Celular").fill("5512345678");
  await data.getByRole("button", { name: "Guardar datos" }).click();
  await expect(data.getByText("Escribe el celular con lada internacional")).toBeVisible();
  await data.getByLabel("Celular").fill("+52 55 1234 5678");
  await data.getByRole("button", { name: "Guardar datos" }).click();
  await expect(data.getByText("Datos guardados.")).toBeVisible();

  // Una foto horizontal de 300 × 150: al subirla se recorta cuadrada.
  const wide = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 150;
    canvas.getContext("2d")?.fillRect(0, 0, 300, 150);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Foto de perfil").setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: Buffer.from(wide, "base64"),
  });
  const cropper = page.getByRole("dialog", { name: "Recorta tu foto" });
  const frame = cropper.getByRole("group", { name: "Encuadre" });
  await frame.focus();
  await frame.press("ArrowRight");
  await frame.press("+");
  await expect(cropper.getByLabel("Zoom")).toHaveValue("1.25");
  await cropper.getByRole("button", { name: "Guardar foto" }).click();
  await expect(cropper).toBeHidden();
  await expect(page.getByText("Foto actualizada.")).toBeVisible();

  // El dueño vuelve a ver lo que guardó.
  await page.reload();
  await expect(dayButton(data, "Fecha de nacimiento")).toContainText(shownDay("2008-05-20"));
  await expect(data.getByLabel("Celular")).toHaveValue("+525512345678");

  await visitor.goto(`/jugadores/${username}`);
  // Servidor e idiomas, en Datos; el banner lleva la nacionalidad.
  const facts = visitor.getByRole("list", { name: "Datos del jugador" });
  await expect(facts).toContainText("México");
  await expect(facts).not.toContainText("LAN");
  const details = visitor.getByRole("region", { name: "Datos" });
  await expect(details).toContainText("LAN");
  // Hasta dos idiomas y «+N»; la lista completa queda para lectores de pantalla.
  await expect(details).toContainText("Español, Inglés +1");
  await expect(details).toContainText("Español, Inglés y Portugués");
  const photo = visitor.getByRole("img", { name: `Foto de ${username}` });
  await expect(photo).toBeVisible();
  // Se guardó el recorte, no la original: 150 px de alto con zoom 1.25.
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
    .toEqual([120, 120]);
  await expect(visitor.getByRole("main")).not.toContainText("2008");
  await expect(visitor.getByRole("main")).not.toContainText("1234");

  // Si lo activa, se ven la fecha y la edad; el celular, nunca.
  await data.getByLabel("Mostrar mi fecha de nacimiento y mi edad").check();
  await data.getByRole("button", { name: "Guardar datos" }).click();
  await expect(data.getByText("Datos guardados.")).toBeVisible();
  await visitor.reload();
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" })
    .format(new Date())
    .split("-")
    .map(Number);
  const age = year - 2008 - (month < 5 || (month === 5 && day < 20) ? 1 : 0);
  await expect(facts).toContainText(`20 may 2008(${age} años)`);
  await expect(visitor.getByRole("main")).not.toContainText("1234");
});
