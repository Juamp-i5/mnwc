import { describe, expect, it } from "vitest";
import { RIOT_PLATFORMS, RIOT_REGIONS } from "@/lib/riot/servers";

describe("RIOT_REGIONS", () => {
  it("las partidas de cada servidor se piden a su región de Riot", () => {
    expect(RIOT_REGIONS.LAN).toBe("americas");
    expect(RIOT_REGIONS.EUW).toBe("europe");
    expect(RIOT_REGIONS.KR).toBe("asia");
    expect(RIOT_REGIONS.OCE).toBe("sea");
  });

  it("cubre todos los servidores", () => {
    expect(Object.keys(RIOT_REGIONS).sort()).toEqual(Object.keys(RIOT_PLATFORMS).sort());
  });
});
