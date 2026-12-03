import { describe, expect, it } from "vitest";
import {
  formatWait,
  hasRiotKeys,
  riotIdSchema,
  soloRank,
  soloStats,
  recentChampions,
  parseRecentGames,
  summarizeGames,
} from "@/lib/riot/rules";

const entry = (tier: string, rank: string, queueType = "RANKED_SOLO_5x5") => ({
  queueType,
  tier,
  rank,
});

describe("riotIdSchema", () => {
  it.each([
    ["Faker#LAN", "Faker", "LAN"],
    ["  Dos Palabras # 1234 ", "Dos Palabras", "1234"],
    ["ñandú ☆#ñu", "ñandú ☆", "ñu"],
    // El cliente de Riot agrega marcas invisibles al copiar.
    ["⁦Faker⁩#LAN​", "Faker", "LAN"],
    // 16 caracteres, aunque en UTF-16 ocupen 32.
    [`${"😀".repeat(16)}#LAN`, "😀".repeat(16), "LAN"],
  ])("acepta %j", (value, gameName, tagLine) => {
    expect(riotIdSchema.parse(value)).toEqual({ gameName, tagLine });
  });

  it.each([
    "",
    "Faker",
    "#LAN",
    "Faker#",
    "Faker# ",
    "Fa#ker#LAN",
    "Faker#LAN123",
    `${"a".repeat(17)}#LAN`,
    "Fa\nker#LAN",
    null,
    7,
  ])("rechaza %j", (value) => {
    const result = riotIdSchema.safeParse(value);
    expect(result.error?.issues[0].message).toBe(
      "Escribe tu Riot ID completo, por ejemplo Nombre#LAN.",
    );
  });
});

describe("soloRank", () => {
  it.each([
    ["IRON", "IV", "Hierro", "IV"],
    ["BRONZE", "III", "Bronce", "III"],
    ["SILVER", "II", "Plata", "II"],
    ["GOLD", "I", "Oro", "I"],
    ["PLATINUM", "IV", "Platino", "IV"],
    ["EMERALD", "IV", "Esmeralda", "IV"],
    ["DIAMOND", "I", "Diamante", "I"],
  ])("%s %s", (tier, rank, league, division) => {
    expect(soloRank([entry(tier, rank)])).toEqual({ league, division });
  });

  it.each([
    ["MASTER", "Maestro"],
    ["GRANDMASTER", "Gran Maestro"],
    ["CHALLENGER", "Challenger"],
  ])("%s no tiene división aunque Riot mande I", (tier, league) => {
    expect(soloRank([entry(tier, "I")])).toEqual({ league, division: null });
  });

  it("sin clasificar queda nulo", () => {
    expect(soloRank([])).toBeNull();
  });

  it("solo cuenta SoloQ", () => {
    const flex = entry("DIAMOND", "I", "RANKED_FLEX_SR");
    expect(soloRank([flex])).toBeNull();
    expect(soloRank([flex, entry("GOLD", "II")])).toEqual({
      league: "Oro",
      division: "II",
    });
  });

  it.each([
    ["una liga desconocida", entry("ADAMANTIO", "I")],
    ["una división desconocida", entry("GOLD", "V")],
    ["una fila sin liga", { queueType: "RANKED_SOLO_5x5" }],
  ])("%s es un error, no sin clasificar", (_name, row) => {
    expect(() => soloRank([row])).toThrow();
  });
});

describe("soloStats", () => {
  it("lleva el rango con sus LP, victorias y derrotas de SoloQ", () => {
    const row = { ...entry("GOLD", "II"), leaguePoints: 54, wins: 30, losses: 25 };
    const flex = { ...entry("DIAMOND", "I", "RANKED_FLEX_SR"), leaguePoints: 9, wins: 1, losses: 1 };
    expect(soloStats([flex, row])).toEqual({
      rank: { league: "Oro", division: "II" },
      points: 54,
      wins: 30,
      losses: 25,
    });
  });

  it("sin clasificar queda nulo", () => {
    expect(soloStats([])).toBeNull();
  });

  it("si Riot no manda los números, quedan vacíos", () => {
    expect(soloStats([entry("SILVER", "IV")])).toEqual({
      rank: { league: "Plata", division: "IV" },
      points: null,
      wins: null,
      losses: null,
    });
  });
});

describe("recentChampions", () => {
  const game = (champion: string, win: boolean) => ({ champion, win });

  it("los más jugados primero, con sus partidas y victorias", () => {
    expect(
      recentChampions([
        game("Ahri", true),
        game("Lux", false),
        game("Ahri", false),
        game("Zed", true),
        game("Ahri", true),
        game("Lux", true),
      ]),
    ).toEqual([
      { champion: "Ahri", games: 3, wins: 2 },
      { champion: "Lux", games: 2, wins: 1 },
      { champion: "Zed", games: 1, wins: 1 },
    ]);
  });

  it("solo los tres primeros; en empate, el que jugó más recientemente", () => {
    expect(
      recentChampions(["Ahri", "Lux", "Zed", "Jinx"].map((name) => game(name, false))).map(
        ({ champion }) => champion,
      ),
    ).toEqual(["Ahri", "Lux", "Zed"]);
  });

  it("sin partidas, ninguno", () => {
    expect(recentChampions([])).toEqual([]);
  });
});

describe("summarizeGames", () => {
  const game = (champion: string, win: boolean, kills = 0, deaths = 0, assists = 0) => ({
    champion,
    win,
    kills,
    deaths,
    assists,
  });

  it("junta campeones, KDA promedio y racha de sus últimas partidas", () => {
    expect(
      summarizeGames([
        game("Ahri", true, 10, 2, 5),
        game("Ahri", true, 4, 4, 8),
        game("Lux", false, 1, 6, 9),
        game("Ahri", true, 6, 1, 3),
      ]),
    ).toEqual({
      games: 4,
      champions: [
        { champion: "Ahri", games: 3, wins: 3 },
        { champion: "Lux", games: 1, wins: 0 },
      ],
      kda: { kills: 5.3, deaths: 3.3, assists: 6.3 },
      streak: 2,
    });
  });

  it("una racha de derrotas es negativa", () => {
    expect(summarizeGames([game("Zed", false), game("Zed", false), game("Zed", true)]).streak).toBe(-2);
  });

  it("sin partidas no hay KDA ni racha", () => {
    expect(summarizeGames([])).toEqual({ games: 0, champions: [], kda: null, streak: 0 });
  });
});

describe("parseRecentGames", () => {
  it("lee el resumen guardado", () => {
    const saved = {
      games: 2,
      champions: [{ champion: "Ahri", games: 2, wins: 1 }],
      kda: { kills: 3, deaths: 2, assists: 1 },
      streak: -1,
    };
    expect(parseRecentGames(saved)).toEqual(saved);
  });

  it("algo inválido queda como sin partidas, sin romper la página", () => {
    const empty = { games: 0, champions: [], kda: null, streak: 0 };
    expect(parseRecentGames({})).toEqual(empty);
    expect(parseRecentGames(null)).toEqual(empty);
    expect(parseRecentGames({ games: 1, champions: "Ahri" })).toEqual(empty);
  });
});

describe("formatWait", () => {
  it.each([
    [360, "6:00"],
    [61, "1:01"],
    [59, "0:59"],
    [0, "0:00"],
  ])("%i segundos son %s", (seconds, expected) => {
    expect(formatWait(seconds)).toBe(expected);
  });
});

describe("hasRiotKeys", () => {
  const both = { RIOT_API_KEY: "a", SUPABASE_SECRET_KEY: "b" };

  it("exige las dos llaves", () => {
    expect(hasRiotKeys(both)).toBe(true);
    expect(hasRiotKeys({ ...both, RIOT_API_KEY: undefined })).toBe(false);
    expect(hasRiotKeys({ ...both, RIOT_API_KEY: " " })).toBe(false);
    expect(hasRiotKeys({ ...both, SUPABASE_SECRET_KEY: "" })).toBe(false);
    expect(hasRiotKeys({})).toBe(false);
  });
});
