import { describe, expect, it } from "vitest";
import { teamErrorMessage } from "@/lib/teams/errors";

describe("teamErrorMessage", () => {
  it.each([
    ["equipos_nombre_uk", "Ya existe un equipo con ese nombre."],
    ["invitaciones_equipos_pendiente_uk", "Ya tiene una invitación pendiente."],
    ["jugadores_equipos_miembro_uk", "El jugador ya está en el equipo."],
  ])("explica la restricción %s", (constraint, expected) => {
    const message = `duplicate key value violates unique constraint "${constraint}"`;
    expect(teamErrorMessage({ code: "23505", message })).toBe(expected);
  });

  it("muestra los mensajes propios de la base", () => {
    expect(
      teamErrorMessage({
        code: "P0001",
        message: "La invitación ya no está pendiente",
      }),
    ).toBe("La invitación ya no está pendiente.");
  });

  it("explica la falta de permiso", () => {
    expect(
      teamErrorMessage({ code: "42501", message: "permission denied for x" }),
    ).toBe("No tienes permiso para hacer esto.");
  });

  it.each(["23505", "23514", "XX000"])("no revela el error %s", (code) => {
    expect(teamErrorMessage({ code, message: "secreto interno" })).toBe(
      "No se pudo completar. Inténtalo de nuevo.",
    );
  });
});
