import { checkAccessibility } from "./accessibility";
import { queryDatabase, runInDatabase } from "./database";
import { expect, test, text, uniqueName } from "./fixtures";
import {
  expectUnread,
  notification,
  openNotifications,
} from "./notifications";
import { pick } from "./pick";
import { RIOT_API_URL } from "./riot-env";
import { createTeam, type Player } from "./teams";
import { chooseOption } from "./icon-select";

type RiotAccount = {
  puuid: string;
  gameName: string;
  tagLine: string;
  icon?: number;
  entries?: unknown[];
  games?: { champion: string; win: boolean }[];
  status?: number;
};

async function setAccount(changes: Partial<RiotAccount> = {}) {
  const account: RiotAccount = {
    puuid: uniqueName("puuid-"),
    gameName: uniqueName("Riot "),
    tagLine: "LAN",
    icon: 5000,
    ...changes,
  };
  const response = await fetch(`${RIOT_API_URL}/cuentas`, {
    method: "PUT",
    body: JSON.stringify(account),
  });
  expect(response.ok).toBe(true);
  return account;
}

const riotId = ({ gameName, tagLine }: RiotAccount) => `${gameName}#${tagLine}`;

/** Da por pasados esos segundos, en la base local. */
async function pass({ username }: Player, seconds: number) {
  expect(username).toMatch(/^\w+$/);
  const elapsed = `interval '${seconds} seconds'`;
  await runInDatabase(
    `update privado.verificaciones_riot v
     set ultimo_intento_en = ultimo_intento_en - ${elapsed},
         siguiente_en = siguiente_en - ${elapsed},
         vence_en = vence_en - ${elapsed}
     from public.perfiles p
     where p.id = v.perfil_id and p.nombre_usuario = '${username}'`,
  );
}

async function search({ page }: Player, value: string, server = "LAN") {
  await page.getByLabel("Servidor").selectOption(server);
  await page.getByLabel("Riot ID").fill(value);
  await page.getByRole("button", { name: /^Buscar/ }).click();
}

/** Busca la cuenta y devuelve el número del ícono que pide la página. */
async function startVerification(
  player: Player,
  account: RiotAccount,
  server = "LAN",
) {
  const { page } = player;
  // El ícono vive en el CDN de Riot; aquí no se descarga.
  await page.route("https://ddragon.leagueoflegends.com/**", (route) =>
    route.abort(),
  );
  await page.goto("/perfil/riot");
  await search(player, riotId(account), server);
  await expect(
    page.getByRole("heading", { name: `Verifica ${riotId(account)}` }),
  ).toBeVisible();
  const alt = await page
    .getByAltText(/Ícono de invocador número/)
    .getAttribute("alt");
  return Number(alt?.match(/\d+$/)?.[0]);
}

/** Pasan los 6 minutos y se vuelve a la página, que comprueba sola. */
async function comeBack(player: Player) {
  await pass(player, 360);
  await player.page.goto("/perfil/riot");
}

const LINKED = "Tu cuenta ya está vinculada. Ya puedes cambiar tu ícono.";
const RETRYING = "Déjalo puesto: lo intentaremos una vez más en un minuto.";
const status = ({ page }: Player) => page.getByRole("main").getByRole("status");

async function link(player: Player, account: RiotAccount) {
  const icon = await startVerification(player, account);
  await setAccount({ ...account, icon });
  await comeBack(player);
  await expect(status(player)).toHaveText(LINKED);
}

test("se vincula una cuenta de otro servidor", async ({ newPlayer }) => {
  const player = await newPlayer();
  const account = await setAccount({ tagLine: "NA1" });
  const icon = await startVerification(player, account, "NA");
  await setAccount({ ...account, icon });
  await comeBack(player);
  await expect(status(player)).toHaveText(LINKED);

  expect(player.username).toMatch(/^\w+$/);
  expect(
    await queryDatabase(
      `select c.region from public.cuentas_riot c
       join public.perfiles p on p.id = c.perfil_id
       where p.nombre_usuario = '${player.username}'`,
    ),
  ).toBe("NA");
});

const solo = (tier: string, rank: string, leaguePoints: number, wins: number, losses: number) => [
  { queueType: "RANKED_SOLO_5x5", tier, rank, leaguePoints, wins, losses },
];

test("el rango se guarda con LP, se actualiza y sale en el ladder", async ({
  newPlayer,
  page: visitor,
}) => {
  const player = await newPlayer();
  const account = await setAccount({ entries: solo("GOLD", "II", 40, 12, 8) });
  await link(player, account);
  const linked = player.page.getByRole("list", { name: "Cuentas vinculadas" });
  await expect(linked).toContainText("40 LP");
  await expect(linked).toContainText("12 V – 8 D (60%)");

  // Recién vinculada: hay que esperar para no gastar la clave de Riot.
  const refresh = linked.getByRole("button", { name: "Actualizar rango" });
  await refresh.click();
  await expect(linked).toContainText("Ya se actualizó hace poco.");

  await setAccount({ ...account, entries: solo("DIAMOND", "IV", 10, 20, 10) });
  await runInDatabase(
    `update public.cuentas_riot set rango_actualizado_en = now() - interval '11 minutes'
     where puuid = '${account.puuid}'`,
  );
  await player.page.reload();

  const oneMinuteLater = () =>
    runInDatabase(
      `update public.cuentas_riot set rango_pedido_en = rango_pedido_en - interval '1 minute'
       where puuid = '${account.puuid}'`,
    );

  // Si Riot está saturado (429), el turno no se devuelve: reintentar lo satura más.
  await setAccount({ ...account, status: 429 });
  await refresh.click();
  await expect(linked).toContainText(
    "Riot recibió demasiadas consultas. Puedes volver a pedirlo en 10 minutos.",
  );
  await oneMinuteLater();
  await player.page.reload();
  await refresh.click();
  await expect(linked).toContainText("Ya se actualizó hace poco.");
  await runInDatabase(
    `update public.cuentas_riot set rango_pedido_en = now() - interval '11 minutes'
     where puuid = '${account.puuid}'`,
  );
  await player.page.reload();

  // Si Riot falla de otro modo, el turno se devuelve con un minuto de espera.
  await setAccount({ ...account, status: 503 });
  await refresh.click();
  await expect(linked).toContainText("No se pudo consultar a Riot.");
  await setAccount({ ...account, entries: solo("DIAMOND", "IV", 10, 20, 10) });
  await player.page.reload();
  await refresh.click();
  await expect(linked).toContainText("Ya se actualizó hace poco.");
  await oneMinuteLater();
  await player.page.reload();
  await refresh.click();
  await expect(linked).toContainText("Diamante IV");
  await expect(linked).toContainText("10 LP");

  await visitor.goto("/soloq");
  const row = visitor.getByRole("row").filter({ hasText: player.username });
  await expect(row).toContainText("Diamante IV");
  await expect(row).toContainText("10 LP");
  await expect(row).toContainText("20 – 10");
  await expect(row).toContainText("67%");
});

test("en Duo se ven sus campeones recientes y su winrate", async ({
  newPlayer,
  page: visitor,
}) => {
  const player = await newPlayer();
  const game = (champion: string, win: boolean, kills: number, deaths: number, assists: number) => ({
    champion,
    win,
    kills,
    deaths,
    assists,
  });
  const account = await setAccount({
    entries: solo("GOLD", "II", 40, 12, 8),
    games: [
      game("Ahri", true, 10, 2, 5),
      game("Ahri", true, 4, 4, 8),
      game("MonkeyKing", false, 1, 6, 9),
      game("Lux", true, 6, 1, 3),
      game("Ahri", false, 3, 3, 3),
    ],
  });
  await link(player, account);

  await player.page.goto("/duo/publicar");
  const mine = player.page.getByRole("region", { name: "Tu anuncio" });
  await chooseOption(mine, "Tu rol", "Mid");
  await pick(mine, "Roles que buscas en tu duo", "Jungla");
  await mine.getByRole("button", { name: "Publicar anuncio" }).click();
  await expect(mine.getByText("Anuncio publicado. Vence en 7 días.")).toBeVisible();

  await visitor.goto("/duo");
  const row = visitor.getByRole("row").filter({ hasText: player.username });
  await expect(row).toContainText("12 victorias y 8 derrotas en SoloQ");
  await expect(row).toContainText("60%");
  await expect(row).toContainText("2 victorias seguidas");
  // KDA promedio de sus últimas partidas y su proporción.
  await expect(row).toContainText("4.8 / 3.2 / 5.6");
  await expect(row).toContainText("3.25");
  const champions = row.getByRole("list", { name: "Campeones recientes" });
  await expect(champions.getByRole("listitem")).toHaveText(["Ahri:67%", "Wukong:0%", "Lux:100%"]);
});

test("sin sesión lleva a entrar", async ({ page }) => {
  await page.goto("/perfil/riot");
  await expect(page).toHaveURL("/auth/login?next=%2Fperfil%2Friot");
});

test("con la página abierta se vincula sola a los 6 minutos", async ({
  newPlayer,
}) => {
  const player = await newPlayer();
  const { page } = player;
  const account = await setAccount({
    entries: [
      { queueType: "RANKED_FLEX_SR", tier: "DIAMOND", rank: "I" },
      { queueType: "RANKED_SOLO_5x5", tier: "GOLD", rank: "II" },
    ],
  });
  await page.goto("/perfil");
  await page.getByRole("link", { name: "Vincular cuenta de Riot" }).click();
  await expect(page).toHaveURL("/perfil/riot");

  await page.clock.install();
  const icon = await startVerification(player, account);
  expect(icon).toBeLessThanOrEqual(28);
  await expect(text(page, "Déjalo puesto")).toBeVisible();
  await expect(page.getByRole("timer")).toContainText(
    /^Comprobaremos en (6:00|5:5\d)$/,
  );

  await setAccount({ ...account, icon });
  await pass(player, 360);
  await page.clock.fastForward("06:00");
  await expect(status(player)).toHaveText(LINKED);
  await expectUnread(page, 1);

  const main = page.getByRole("main");
  await expect(
    main.getByText(riotId(account), { exact: true }),
  ).toBeVisible();
  await expect(main.getByText("Oro II")).toBeVisible();
  // Una por servidor: LAN ya no se ofrece para otra.
  await expect(
    page.getByLabel("Servidor").locator('option[value="LAN"]'),
  ).toHaveCount(0);

  await page
    .getByRole("button", { name: `Desvincular ${riotId(account)}` })
    .click();
  await page.getByRole("button", { name: "Sí, desvincular" }).click();
  await expect(page.getByLabel("Riot ID")).toBeVisible();
  await expect(status(player)).toBeEmpty();
  await expect(main.getByText(riotId(account))).toHaveCount(0);
});

test("si a los 6 minutos no está, reintenta y se vincula", async ({
  newPlayer,
}) => {
  const player = await newPlayer();
  const { page } = player;
  const account = await setAccount();
  await page.clock.install();
  const icon = await startVerification(player, account);

  await pass(player, 360);
  await page.clock.fastForward("06:00");
  await expect(status(player)).toContainText(RETRYING);
  await expect(page.getByRole("timer")).toContainText(/(1:00|0:5\d)$/);

  await setAccount({ ...account, icon });
  await pass(player, 60);
  await page.clock.fastForward("01:00");
  await expect(status(player)).toHaveText(LINKED);
  await expect(text(page, "Sin clasificar")).toBeVisible();
});

test("si el reintento falla, avisa y deja buscar otra vez", async ({
  newPlayer,
}) => {
  const player = await newPlayer();
  const { page } = player;
  const account = await setAccount();
  await page.clock.install();
  await startVerification(player, account);

  await pass(player, 360);
  await page.clock.fastForward("06:00");
  await expect(status(player)).toContainText(RETRYING);
  await pass(player, 60);
  await page.clock.fastForward("01:00");
  const failure = `No se pudo vincular ${riotId(account)}`;
  await expect(status(player)).toContainText(failure);
  await expect(page.getByRole("timer")).toHaveCount(0);

  await page.reload();
  await expect(status(player)).toContainText(failure);
  await expectUnread(page, 1);
  await openNotifications(page);
  await notification(page, failure).getByRole("button").click();
  await expect(page).toHaveURL("/perfil/riot");
  await expectUnread(page, 0);

  await startVerification(player, account);
  await expect(status(player)).toBeEmpty();
});

test("se comprueba desde otra página sin perder lo escrito", async ({
  newPlayer,
}) => {
  const player = await newPlayer();
  const { page } = player;
  const account = await setAccount();
  const team = await createTeam(page);
  await page.clock.install();
  const icon = await startVerification(player, account);
  await setAccount({ ...account, icon });

  await page.goto("/equipos/crear");
  await expectUnread(page, 0);
  await page.getByLabel("Nombre del equipo").fill(team.name);
  await chooseOption(page, "Rol de juego", "Mid");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  const error = text(page, "Ya existe un equipo con ese nombre.");
  await expect(error).toBeVisible();
  await page.getByLabel("Nombre del equipo").fill("A medias");
  await pass(player, 360);
  await page.clock.fastForward("06:00");
  await expectUnread(page, 1);
  await expect(error).toBeVisible();
  await expect(page.getByLabel("Nombre del equipo")).toHaveValue("A medias");

  await openNotifications(page);
  await notification(page, `Tu cuenta ${riotId(account)} quedó vinculada.`)
    .getByRole("button")
    .click();
  await expect(page).toHaveURL("/perfil/riot");
  await expect(status(player)).toHaveText(LINKED);
  await expectUnread(page, 0);
});

test("antes de los 6 minutos no comprueba aunque el ícono ya esté", async ({
  newPlayer,
}) => {
  const player = await newPlayer();
  const { page } = player;
  const account = await setAccount();
  await page.clock.install();
  const icon = await startVerification(player, account);
  await setAccount({ ...account, icon });

  // El navegador se adelanta, pero en la base no ha pasado el tiempo.
  const checked = page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
  await page.clock.fastForward("06:00");
  await (await checked).finished();
  await expect(page.getByRole("timer")).toContainText(/^Comprobaremos en /);
  await expect(status(player)).toBeEmpty();
});

test("quien no vuelve en 10 minutos se entera de que falló", async ({
  newPlayer,
}) => {
  const player = await newPlayer();
  const account = await setAccount();
  const icon = await startVerification(player, account);
  await setAccount({ ...account, icon });
  await pass(player, 600);
  await player.page.goto("/perfil/riot");
  await expect(status(player)).toContainText("No se pudo vincular");

  await runInDatabase("select privado.cerrar_verificaciones_riot_vencidas()");
  await player.page.reload();
  await expectUnread(player.page, 1);
});

test("quien vuelve a tiempo se vincula", async ({ newPlayer }) => {
  const player = await newPlayer();
  await link(player, await setAccount());
});

test("nunca pide el ícono que la cuenta ya usa", async ({ newPlayer }) => {
  const player = await newPlayer();
  const account = await setAccount({ icon: 3 });
  expect(await startVerification(player, account)).not.toBe(3);
  await comeBack(player);
  await expect(status(player)).toContainText(RETRYING);
});

test("una cuenta vinculada no la puede pedir otro perfil", async ({
  newPlayer,
}) => {
  const account = await setAccount();
  await link(await newPlayer(), account);

  const other = await newPlayer();
  await other.page.goto("/perfil/riot");
  await search(other, riotId(account));
  await expect(
    text(other.page, "ya está vinculada a otro perfil"),
  ).toBeVisible();
});

test("explica por qué no encuentra la cuenta", async ({ newPlayer }) => {
  const player = await newPlayer();
  const { page } = player;
  const otherServer = await setAccount({ icon: undefined });
  const busy = await setAccount({ status: 429 });
  const broken = await setAccount({ status: 500 });
  await page.goto("/perfil/riot");

  const cases = [
    ["SinEtiqueta", "Escribe tu Riot ID completo"],
    [`${uniqueName("Nadie ")}#LAN`, "No existe una cuenta"],
    [riotId(otherServer), "Esa cuenta no juega en LAN."],
    [riotId(busy), "Riot recibió demasiadas consultas"],
    [riotId(broken), "No se pudo consultar a Riot"],
  ];
  for (const [value, message] of cases) {
    await pass(player, 30);
    await search(player, value);
    await expect(text(page, message)).toBeVisible();
    await expect(page.getByLabel("Riot ID")).toHaveValue(value);
  }
});

test("hay que esperar 30 segundos entre búsquedas", async ({ newPlayer }) => {
  const player = await newPlayer();
  const { page } = player;
  const account = await setAccount();
  await page.goto("/perfil/riot");
  await search(player, `${uniqueName("Nadie ")}#LAN`);
  await expect(text(page, "No existe una cuenta")).toBeVisible();

  await search(player, riotId(account));
  await expect(
    text(page, /Espera \d+ s antes de intentar otra vez\./),
  ).toBeVisible();

  await pass(player, 30);
  await search(player, riotId(account));
  await expect(
    page.getByRole("heading", { name: `Verifica ${riotId(account)}` }),
  ).toBeVisible();
});

test("todas las vistas son accesibles", async ({ newPlayer }) => {
  const player = await newPlayer();
  const { page } = player;
  const checkView = async () => {
    await checkAccessibility(page, "/perfil/riot");
    await page.setViewportSize({ width: 1280, height: 720 });
  };

  await checkView();
  const account = await setAccount();
  await startVerification(player, account);
  await checkView();

  await pass(player, 600);
  await checkView();

  await link(player, account);
  await checkView();
});
