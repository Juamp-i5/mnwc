import { describe, expect, it } from "vitest";
import { hideCommentSchema, removePhotoSchema } from "@/lib/moderation/schemas";

const PLAYER = "00000000-0000-4000-8000-000000000001";

describe("removePhotoSchema", () => {
  it("limpia el motivo", () => {
    expect(
      removePhotoSchema.parse({ perfil_id: PLAYER, motivo: "  Ofensiva " }),
    ).toEqual({
      perfil_id: PLAYER,
      motivo: "Ofensiva",
    });
  });

  it.each([
    [{ perfil_id: PLAYER, motivo: "   " }, "Escribe el motivo."],
    [
      { perfil_id: PLAYER, motivo: "x".repeat(501) },
      "El motivo debe tener hasta 500 caracteres.",
    ],
    [{ perfil_id: "no", motivo: "Ofensiva" }, "Los datos no son válidos."],
  ])("rechaza %j", (input, message) => {
    expect(removePhotoSchema.safeParse(input).error?.issues[0].message).toBe(
      message,
    );
  });
});

describe("hideCommentSchema", () => {
  it("convierte el id", () => {
    expect(
      hideCommentSchema.parse({ resena_id: "12", motivo: "Insulto" }),
    ).toEqual({
      resena_id: 12,
      motivo: "Insulto",
    });
  });

  it("rechaza un id que no es número", () => {
    expect(
      hideCommentSchema.safeParse({ resena_id: "x", motivo: "Insulto" }).error
        ?.issues[0].message,
    ).toBe("Los datos no son válidos.");
  });
});
