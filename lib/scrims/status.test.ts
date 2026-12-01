import { describe, expect, it } from "vitest";
import { describeServers, scrimView, type ScrimState } from "@/lib/scrims/status";

const now = new Date("2026-12-01T12:00:00Z");
const future = "2026-12-02T01:00:00Z";
const past = "2026-12-01T11:00:00Z";

function view(
  state: ScrimState,
  captained: number[],
  { startsAt = future, rivalId = 2 as number | null } = {},
) {
  return scrimView(
    { state, startsAt, hostId: 1, rivalId: state === "disponible" ? null : rivalId },
    captained,
    now,
  );
}

describe("scrimView", () => {
  it("una disponible la acepta cualquier equipo que capitanees, menos el anfitrión", () => {
    expect(view("disponible", [1, 3, 4])).toMatchObject({
      role: "anfitrion",
      label: "Disponible",
      acceptTeamIds: [3, 4],
      canRespond: false,
      canCancel: true,
      showContact: false,
    });
    expect(view("disponible", []).acceptTeamIds).toEqual([]);
  });

  it("después de jugarla, califican sus dos equipos y nadie más", () => {
    expect(view("jugada", [1]).canRate).toBe(true);
    expect(view("jugada", [2]).canRate).toBe(true);
    expect(view("jugada", [3]).canRate).toBe(false);
    expect(view("confirmada", [1]).canRate).toBe(false);
  });

  it("dice dónde se juega o, si no se sabe, dónde se busca", () => {
    expect(describeServers({ server: "NA", offeredServers: ["EUW", "NA"] })).toBe("NA");
    expect(describeServers({ server: null, offeredServers: ["EUW", "NA"] })).toBe(
      "EUW / NA",
    );
  });

  it("empezada, una disponible ya no se acepta ni se cancela", () => {
    expect(view("disponible", [1, 3], { startsAt: past })).toMatchObject({
      label: "Ya empezó",
      acceptTeamIds: [],
      canCancel: false,
    });
  });

  it.each([
    [[1], "anfitrion", "Te toca confirmar", true],
    [[2], "rival", "Esperando al anfitrión", false],
    [[3], null, "Tomada", false],
  ] as const)(
    "tomada, con %j eres %s",
    (captained, role, label, canRespond) => {
      expect(view("tomada", [...captained])).toMatchObject({
        role,
        label,
        acceptTeamIds: [],
        canRespond,
        canCancel: role !== null,
      });
    },
  );

  it("empezada, una tomada ya no se responde", () => {
    expect(view("tomada", [1], { startsAt: past })).toMatchObject({
      canRespond: false,
      canCancel: false,
    });
  });

  it("confirmada, los dos capitanes ven el contacto y pueden cancelar aunque ya empezó", () => {
    for (const captained of [[1], [2]]) {
      expect(view("confirmada", captained, { startsAt: past })).toMatchObject({
        label: "Confirmada",
        canCancel: true,
        showContact: true,
      });
    }
    expect(view("confirmada", [3])).toMatchObject({
      canCancel: false,
      showContact: false,
    });
  });

  it.each([
    ["jugada", "Jugada", true],
    ["cancelada", "Cancelada", false],
  ] as const)("%s ya no se toca", (state, label, showContact) => {
    expect(view(state, [1])).toMatchObject({
      label,
      acceptTeamIds: [],
      canRespond: false,
      canCancel: false,
      showContact,
    });
  });
});
