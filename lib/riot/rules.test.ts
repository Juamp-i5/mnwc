import { describe, expect, it } from "vitest";
import {
  formatWait,
  hasRiotKeys,
  riotIdSchema,
  soloRank,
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
