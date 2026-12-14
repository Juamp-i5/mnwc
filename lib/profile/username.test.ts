import { describe, expect, it } from "vitest";
import {
  minimumAgeSchema,
  profileErrorMessage,
  usernameSchema,
} from "@/lib/profile/username";

describe("usernameSchema", () => {
  it.each([
    ["abc", "abc"],
    ["  Juan.P_5-x  ", "Juan.P_5-x"],
    ["a".repeat(30), "a".repeat(30)],
  ])("acepta %j", (value, expected) => {
    expect(usernameSchema.parse(value)).toBe(expected);
  });

  it.each([
    ["ab", "entre 3 y 30"],
    ["a".repeat(31), "entre 3 y 30"],
    ["", "entre 3 y 30"],
    ["     ", "entre 3 y 30"],
    ["con espacio", "letras sin acentos"],
    ["peña", "letras sin acentos"],
    ["<script>", "letras sin acentos"],
    ["abc\ndef", "letras sin acentos"],
    [null, "Escribe un nombre"],
    [new File([], "x"), "Escribe un nombre"],
  ])("rechaza %j", (value, message) => {
    const result = usernameSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain(message);
  });
});

describe("profileErrorMessage", () => {
  it("explica que el nombre está en uso", () => {
    expect(profileErrorMessage("23505")).toContain("ya está en uso");
  });

  it("explica que el nombre no es válido", () => {
    expect(profileErrorMessage("23514")).toContain("letras sin acentos");
  });

  it.each(["42501", "XX000", undefined])("no revela el error %j", (code) => {
    expect(profileErrorMessage(code)).toBe(
      "No se pudo guardar. Inténtalo de nuevo.",
    );
  });
});

describe("minimumAgeSchema", () => {
  it("acepta la casilla marcada", () => {
    expect(minimumAgeSchema.safeParse("on").success).toBe(true);
  });

  it.each([null, "", "off"])("sin marcar (%j) pide confirmar la edad", (value) => {
    const result = minimumAgeSchema.safeParse(value);
    expect(result.error?.issues[0].message).toBe(
      "Confirma que tienes 13 años o más y aceptas los términos.",
    );
  });
});
