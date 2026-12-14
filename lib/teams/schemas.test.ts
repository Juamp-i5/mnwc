import { describe, expect, it, vi } from "vitest";
import {
  invitationSchema,
  inviteLinkExpirySchema,
  memberRoleSchema,
  renameTeamSchema,
  teamSchema,
} from "@/lib/teams/schemas";

const team = { nombre: "Lobos", tipo: "titular", rol_juego: "mid" };
const invitation = {
  equipo_id: "7",
  nombre_usuario: "jugador",
  tipo: "suplente",
  rol_juego: "top",
};

function firstMessage(result: { error?: { issues: { message: string }[] } }) {
  return result.error?.issues[0].message;
}

describe("teamSchema", () => {
  it("limpia el nombre", () => {
    expect(teamSchema.parse({ ...team, nombre: "  Lobos " })).toEqual(team);
  });

  it("permite staff sin rol de juego", () => {
    const parsed = teamSchema.parse({ ...team, tipo: "staff", rol_juego: "" });
    expect(parsed.rol_juego).toBeUndefined();
  });

  it.each([
    [{ nombre: "ab" }, "entre 3 y 40"],
    [{ nombre: "a".repeat(41) }, "entre 3 y 40"],
    [{ nombre: null }, "Escribe un nombre"],
    [{ tipo: "dueño" }, "Elige un tipo"],
    [{ rol_juego: "" }, "Elige un rol"],
    [{ rol_juego: null }, "Elige un rol"],
    [{ rol_juego: "portero" }, "Elige un rol"],
  ])("rechaza %j", (change, message) => {
    const result = teamSchema.safeParse({ ...team, ...change });
    expect(firstMessage(result)).toContain(message);
  });
});

describe("renameTeamSchema", () => {
  it("limpia el nombre nuevo y valida su largo como al crear", () => {
    expect(renameTeamSchema.parse({ equipo_id: "7", nombre: "  Lobos  " })).toEqual({
      equipo_id: 7,
      nombre: "Lobos",
    });
    expect(
      firstMessage(renameTeamSchema.safeParse({ equipo_id: "7", nombre: "ab" })),
    ).toBe("El nombre debe tener entre 3 y 40 caracteres.");
  });
});

describe("invitationSchema", () => {
  it("convierte el id del equipo", () => {
    expect(invitationSchema.parse(invitation).equipo_id).toBe(7);
  });

  it("lleva una nota opcional", () => {
    expect(invitationSchema.parse(invitation).nota).toBeNull();
    expect(invitationSchema.parse({ ...invitation, nota: " Vimos tu ficha " }).nota).toBe(
      "Vimos tu ficha",
    );
    expect(
      invitationSchema.safeParse({ ...invitation, nota: "a".repeat(501) }).error?.issues[0].message,
    ).toBe("La nota debe tener hasta 500 caracteres.");
  });

  it("lleva un contrato opcional, por fecha o por torneos", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T12:00:00Z"));
    expect(invitationSchema.parse({ ...invitation, contrato_hasta: "", contrato_torneos: "" }))
      .toMatchObject({ contrato_hasta: null, contrato_torneos: null });
    expect(invitationSchema.parse({ ...invitation, contrato_hasta: "2027-06-30" }).contrato_hasta)
      .toBe("2027-06-30");
    expect(invitationSchema.parse({ ...invitation, contrato_torneos: "3" }).contrato_torneos)
      .toBe(3);
    expect(
      firstMessage(
        invitationSchema.safeParse({
          ...invitation,
          contrato_hasta: "2027-06-30",
          contrato_torneos: "3",
        }),
      ),
    ).toBe("Elige un contrato por fecha o por torneos, no los dos.");
    expect(
      firstMessage(invitationSchema.safeParse({ ...invitation, contrato_hasta: "2026-12-02" })),
    ).toBe("El contrato debe terminar después de hoy.");
    expect(
      firstMessage(invitationSchema.safeParse({ ...invitation, contrato_torneos: "21" })),
    ).toBe("El contrato es de 1 a 20 torneos.");
    vi.useRealTimers();
  });

  it.each([
    { equipo_id: "0" },
    { equipo_id: "1.5" },
    { equipo_id: "abc" },
    { equipo_id: null },
    { nombre_usuario: "a%" },
    { rol_juego: "" },
  ])("rechaza %j", (change) => {
    expect(
      invitationSchema.safeParse({ ...invitation, ...change }).success,
    ).toBe(false);
  });
});

describe("memberRoleSchema", () => {
  const member = {
    equipo_id: "7",
    perfil_id: "11111111-2222-4333-8444-555555555555",
    tipo: "titular",
    rol_juego: "mid",
  };

  it("acepta un cambio válido", () => {
    expect(memberRoleSchema.parse(member).tipo).toBe("titular");
  });

  it.each([{ perfil_id: "1" }, { perfil_id: null }, { rol_juego: "" }])(
    "rechaza %j",
    (change) => {
      const result = memberRoleSchema.safeParse({ ...member, ...change });
      expect(result.success).toBe(false);
    },
  );
});

describe("inviteLinkExpirySchema", () => {
  it.each([
    ["1", 1],
    ["7", 7],
    ["30", 30],
    ["nunca", null],
  ])("%s son %s días", (value, days) => {
    expect(inviteLinkExpirySchema.parse(value)).toBe(days);
  });

  it("sin elegir son 7 días", () => {
    expect(inviteLinkExpirySchema.parse(null)).toBe(7);
  });

  it.each(["3", "0", "-1", "siempre"])("rechaza %j", (value) => {
    expect(inviteLinkExpirySchema.safeParse(value).error?.issues[0].message).toBe(
      "Elige 1, 7 o 30 días, o sin caducidad.",
    );
  });
});
