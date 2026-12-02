// API de Riot falsa: la app de las pruebas nunca llega a la real.
// Las pruebas crean y cambian cuentas con PUT /cuentas.
import { createServer } from "node:http";

type Account = {
  puuid: string;
  gameName: string;
  tagLine: string;
  /** Sin ícono, la cuenta no juega en LAN. */
  icon?: number;
  entries?: unknown[];
  /** Sus últimas partidas de SoloQ, de la más reciente a la más vieja. */
  games?: { champion: string; win: boolean; kills?: number; deaths?: number; assists?: number }[];
  /** Si está, toda consulta de la cuenta responde este estado. */
  status?: number;
};

const { PORT, RIOT_API_KEY } = process.env;
const accounts = new Map<string, Account>();

function reply(path: string): { status: number; body?: unknown } {
  // Una partida se llama <puuid>_<número>; sus ids llevan ?queue y ?count.
  const [kind, ...keys] = path
    .split("?")[0]
    .replace(/\/lol\/match\/v5\/matches\/by-puuid\/([^/]+)\/ids$/, "partidas/$1")
    .replace(/\/lol\/match\/v5\/matches\/(.+)_(\d+)$/, "partida/$1/$2")
    .replace("/riot/account/v1/accounts/by-riot-id/", "cuenta/")
    .replace("/lol/summoner/v4/summoners/by-puuid/", "icono/")
    .replace("/lol/league/v4/entries/by-puuid/", "rango/")
    .split("/")
    .map(decodeURIComponent);

  const account = [...accounts.values()].find((row) =>
    kind === "cuenta"
      ? row.gameName.toLowerCase() === keys[0]?.toLowerCase() &&
        row.tagLine.toLowerCase() === keys[1]?.toLowerCase()
      : row.puuid === keys[0],
  );
  if (!account) return { status: 404 };

  const { puuid, gameName, tagLine, icon, entries = [], games = [], status } = account;
  if (status) return { status };
  if (kind === "partidas") {
    return { status: 200, body: games.map((_, index) => `${puuid}_${index}`) };
  }
  if (kind === "partida") {
    const game = games[Number(keys[1])];
    if (!game) return { status: 404 };
    const { kills = 0, deaths = 0, assists = 0 } = game;
    const participant = { puuid, championName: game.champion, win: game.win, kills, deaths, assists };
    return { status: 200, body: { info: { participants: [participant] } } };
  }
  if (kind === "cuenta") return { status: 200, body: { puuid, gameName, tagLine } };
  if (icon === undefined) return { status: 404 };
  if (kind === "icono") return { status: 200, body: { puuid, profileIconId: icon } };
  return { status: 200, body: entries };
}

createServer(async (request, response) => {
  const path = request.url ?? "/";
  if (path === "/") {
    response.end("listo");
    return;
  }
  if (request.method === "PUT" && path === "/cuentas") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const account = JSON.parse(body) as Account;
    accounts.set(account.puuid, account);
    response.end();
    return;
  }

  const { status, body } =
    request.headers["x-riot-token"] === RIOT_API_KEY
      ? reply(path)
      : { status: 403, body: undefined };
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body ?? { status: { status_code: status } }));
}).listen(Number(PORT), "127.0.0.1");
