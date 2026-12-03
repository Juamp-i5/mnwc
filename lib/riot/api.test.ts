import { createServer, type Server } from "node:http";
import { type AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRiotApi } from "@/lib/riot/api";

type Reply = { status?: number; body?: unknown; delay?: number };

let server: Server;
let baseUrl: string;
let replies: Record<string, Reply>;
let requests: { path: string; token: unknown }[];

beforeEach(async () => {
  replies = {};
  requests = [];
  server = createServer((request, response) => {
    const path = request.url ?? "";
    requests.push({ path, token: request.headers["x-riot-token"] });
    const {
      status = 200,
      body = {},
      delay = 0,
    } = replies[path] ?? { status: 404 };
    setTimeout(() => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(typeof body === "string" ? body : JSON.stringify(body));
    }, delay);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  vi.restoreAllMocks();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const ACCOUNT = "/riot/account/v1/accounts/by-riot-id/Los%20Lobos%2F/LAN";
const SUMMONER = "/lol/summoner/v4/summoners/by-puuid/p-1";
const ENTRIES = "/lol/league/v4/entries/by-puuid/p-1";

const api = (timeoutMs = 2000) =>
  createRiotApi({ apiKey: "clave-secreta", baseUrl, timeoutMs });
const findAccount = () =>
  api().findAccount({ gameName: "Los Lobos/", tagLine: "LAN" });

describe("createRiotApi", () => {
  it("busca la cuenta por Riot ID, codificado y con la clave", async () => {
    replies[ACCOUNT] = {
      body: { puuid: "p-1", gameName: "Los Lobos/", tagLine: "lan", otro: 1 },
    };
    expect(await findAccount()).toEqual({
      ok: true,
      data: { puuid: "p-1", gameName: "Los Lobos/", tagLine: "lan" },
    });
    expect(requests).toEqual([{ path: ACCOUNT, token: "clave-secreta" }]);
  });

  it("lee el ícono actual en el servidor de la cuenta", async () => {
    replies[SUMMONER] = { body: { puuid: "p-1", profileIconId: 5176 } };
    expect(await api().findIcon("p-1", "LAN")).toEqual({ ok: true, data: 5176 });
  });

  it("lee el rango de SoloQ con sus LP, victorias y derrotas", async () => {
    replies[ENTRIES] = {
      body: [
        {
          queueType: "RANKED_SOLO_5x5",
          tier: "GOLD",
          rank: "II",
          leaguePoints: 54,
          wins: 30,
          losses: 25,
        },
      ],
    };
    expect(await api().findSoloStats("p-1", "LAN")).toEqual({
      ok: true,
      data: { rank: { league: "Oro", division: "II" }, points: 54, wins: 30, losses: 25 },
    });
  });

  it("resume sus últimas partidas de SoloQ: campeones, KDA y racha", async () => {
    const ids = "/lol/match/v5/matches/by-puuid/p-1/ids?queue=420&count=10";
    const match = (champion: string, win: boolean) => ({
      body: {
        info: {
          participants: [
            { puuid: "otro", championName: "Teemo", win: !win, kills: 9, deaths: 9, assists: 9 },
            { puuid: "p-1", championName: champion, win, kills: 3, deaths: 1, assists: 2 },
          ],
        },
      },
    });
    replies[ids] = { body: ["LA1_1", "LA1_2", "LA1_3"] };
    replies["/lol/match/v5/matches/LA1_1"] = match("Ahri", true);
    replies["/lol/match/v5/matches/LA1_2"] = match("Lux", false);
    replies["/lol/match/v5/matches/LA1_3"] = match("Ahri", false);
    expect(await api().findRecentGames("p-1", "LAN")).toEqual({
      ok: true,
      data: {
        games: 3,
        champions: [
          { champion: "Ahri", games: 2, wins: 1 },
          { champion: "Lux", games: 1, wins: 0 },
        ],
        kda: { kills: 3, deaths: 1, assists: 2 },
        streak: 1,
      },
    });
  });

  it("si Riot falla en una partida, no inventa campeones", async () => {
    replies["/lol/match/v5/matches/by-puuid/p-1/ids?queue=420&count=10"] = { body: ["LA1_1"] };
    replies["/lol/match/v5/matches/LA1_1"] = { status: 429, body: {} };
    expect(await api().findRecentGames("p-1", "LAN")).toEqual({ ok: false, reason: "busy" });
  });

  it("sin clasificar responde nulo, no un error", async () => {
    replies[ENTRIES] = { body: [] };
    expect(await api().findSoloStats("p-1", "LAN")).toEqual({ ok: true, data: null });
  });

  it.each([
    [404, "not_found"],
    [429, "busy"],
    [400, "unavailable"],
    [401, "unavailable"],
    [403, "unavailable"],
    [500, "unavailable"],
    [503, "unavailable"],
  ])("el estado %i es %s", async (status, reason) => {
    replies[SUMMONER] = { status, body: { status: { message: "x" } } };
    expect(await api().findIcon("p-1", "LAN")).toEqual({ ok: false, reason });
  });

  it.each([
    ["sin el dato esperado", { puuid: "p-1" }],
    ["con otro tipo", { profileIconId: "7" }],
    ["que no es JSON", "<html>"],
  ])("una respuesta %s no está disponible", async (_name, body) => {
    replies[SUMMONER] = { body };
    expect(await api().findIcon("p-1", "LAN")).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });

  it("una liga desconocida no está disponible", async () => {
    replies[ENTRIES] = {
      body: [{ queueType: "RANKED_SOLO_5x5", tier: "NUEVA", rank: "I" }],
    };
    expect(await api().findSoloStats("p-1", "LAN")).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });

  it("deja de esperar si Riot tarda", async () => {
    replies[SUMMONER] = { body: { profileIconId: 7 }, delay: 1000 };
    expect(await api(50).findIcon("p-1", "LAN")).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });

  it("registra el fallo sin la clave, el puuid ni el Riot ID", async () => {
    replies[SUMMONER] = { status: 403 };
    replies[ACCOUNT] = { status: 500 };
    await api().findIcon("p-1", "LAN");
    await findAccount();

    const log = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(log).toContain("403");
    expect(log).toContain("500");
    expect(log).not.toMatch(/clave-secreta|p-1|Lobos/);
  });

  it("no registra un 404: es una respuesta normal", async () => {
    await api().findIcon("p-1", "LAN");
    expect(console.error).not.toHaveBeenCalled();
  });

  it.each(["https://evil.test", "http://localhost.evil.test", "no es url"])(
    "no manda la clave a %s",
    (url) => {
      expect(() => createRiotApi({ apiKey: "x", baseUrl: url })).toThrow(
        "RIOT_API_URL",
      );
    },
  );

  it("sin URL de prueba usa los servidores de Riot", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => Response.json([]));
    const real = createRiotApi({ apiKey: "x" });
    await real.findAccount({ gameName: "a", tagLine: "b" });
    await real.findIcon("p-1", "LAN");
    await real.findSoloStats("p-1", "LAN");
    await real.findIcon("p-1", "EUNE");
    await real.findSoloStats("p-1", "KR");
    expect(
      fetchMock.mock.calls.map(([url]) => new URL(String(url)).origin),
    ).toEqual([
      "https://americas.api.riotgames.com",
      "https://la1.api.riotgames.com",
      "https://la1.api.riotgames.com",
      "https://eun1.api.riotgames.com",
      "https://kr.api.riotgames.com",
    ]);
  });
});
