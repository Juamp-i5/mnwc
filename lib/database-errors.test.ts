import { describe, expect, it } from "vitest";
import { databaseErrorMessage } from "@/lib/database-errors";

describe("databaseErrorMessage", () => {
  it.each([
    ["equipos_nombre_uk", "Ya existe un equipo con ese nombre."],
    ["invitaciones_equipos_pendiente_uk", "Ya tiene una invitación pendiente."],
    ["jugadores_equipos_miembro_uk", "El jugador ya está en el equipo."],
    ["cuentas_riot_perfil_region_uk", "Ya tienes una cuenta vinculada en ese servidor."],
  ])("explica la restricción %s", (constraint, expected) => {
    const message = `duplicate key value violates unique constraint "${constraint}"`;
    expect(databaseErrorMessage({ code: "23505", message })).toBe(expected);
  });

  it("muestra los mensajes propios de la base", () => {
    expect(
      databaseErrorMessage({
        code: "P0001",
        message: "La invitación ya no está pendiente",
      }),
    ).toBe("La invitación ya no está pendiente.");
  });

  it("explica que un bloque de disponibilidad se encima con otro", () => {
    const message =
      'conflicting key value violates exclusion constraint "bloques_disponibilidad_horario_uk"';
    expect(databaseErrorMessage({ code: "23P01", message })).toBe(
      "Ya marcaste parte de ese horario. Borra el bloque que se encima y vuelve a marcarlo.",
    );
  });

  it("explica la falta de permiso", () => {
    expect(
      databaseErrorMessage({ code: "42501", message: "permission denied for x" }),
    ).toBe("No tienes permiso para hacer esto.");
  });

  it.each(["23505", "23514", "XX000"])("no revela el error %s", (code) => {
    expect(databaseErrorMessage({ code, message: "secreto interno" })).toBe(
      "No se pudo completar. Inténtalo de nuevo.",
    );
  });
});
