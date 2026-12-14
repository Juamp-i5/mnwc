import { describe, expect, it } from "vitest";
import { inviteLinkProblem } from "@/lib/teams/invite-link";

const now = new Date("2026-12-14T12:00:00Z");

describe("inviteLinkProblem", () => {
  it.each([
    [{ expiresAt: null, entries: 0 }],
    [{ expiresAt: "2026-12-15T12:00:00Z", entries: 19 }],
  ])("%o todavía sirve", (link) => {
    expect(inviteLinkProblem(link, now)).toBeNull();
  });

  it("caducado ya no sirve", () => {
    expect(inviteLinkProblem({ expiresAt: "2026-12-14T11:59:59Z", entries: 3 }, now)).toBe(
      "Este enlace caducó. Crea uno nuevo para seguir invitando.",
    );
  });

  it("con 20 entradas ya no sirve", () => {
    expect(inviteLinkProblem({ expiresAt: null, entries: 20 }, now)).toBe(
      "Este enlace ya se usó 20 veces. Crea uno nuevo para seguir invitando.",
    );
  });
});
