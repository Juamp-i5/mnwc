import { describe, expect, it } from "vitest";
import { championIconUrl, championName } from "@/lib/riot/champions";

describe("championName", () => {
  it.each([
    ["Ahri", "Ahri"],
    ["LeeSin", "Lee Sin"],
    ["JarvanIV", "Jarvan IV"],
    ["MonkeyKing", "Wukong"],
    ["Chogath", "Cho'Gath"],
    ["KSante", "K'Sante"],
    ["DrMundo", "Dr. Mundo"],
  ])("%s se muestra como %s", (id, name) => {
    expect(championName(id)).toBe(name);
  });
});

describe("championIconUrl", () => {
  it("usa el ícono de Data Dragon, con su id", () => {
    expect(championIconUrl("Ahri")).toMatch(/^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/[\d.]+\/img\/champion\/Ahri\.png$/);
  });

  it("corrige el id que Riot escribe distinto en las partidas", () => {
    expect(championIconUrl("FiddleSticks")).toMatch(/\/Fiddlesticks\.png$/);
  });
});
