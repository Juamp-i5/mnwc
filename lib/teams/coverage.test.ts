import { describe, expect, it } from "vitest";
import { accountCoverage } from "@/lib/teams/coverage";

const member = (type: "titular" | "suplente" | "staff", accountServers: string[]) => ({
  type,
  accountServers,
});

describe("accountCoverage", () => {
  it("cuenta, por servidor del equipo, titulares y suplentes con cuenta ahí", () => {
    const members = [
      ...Array.from({ length: 5 }, () => member("titular", ["LAN", "NA"])),
      member("suplente", ["LAN"]),
      member("staff", ["LAN", "NA"]),
    ];
    expect(accountCoverage(members, ["LAN", "NA"])).toEqual([
      { server: "LAN", starters: 5, substitutes: 1, isReady: true },
      { server: "NA", starters: 5, substitutes: 0, isReady: true },
    ]);
  });

  it("no está listo con menos de 5 titulares con cuenta en el servidor", () => {
    const members = [
      ...Array.from({ length: 4 }, () => member("titular", ["NA"])),
      member("titular", ["LAN"]),
    ];
    expect(accountCoverage(members, ["NA"])).toEqual([
      { server: "NA", starters: 4, substitutes: 0, isReady: false },
    ]);
  });
});
