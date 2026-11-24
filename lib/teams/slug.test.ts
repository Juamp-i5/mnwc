import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/teams/slug";

// Igual que equipos_slug_ck.
const SLUG_CHECK = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe("slugify", () => {
  it.each([
    ["Lobos", "lobos"],
    ["  Los Ñandúes del Ártico ", "los-nandues-del-artico"],
    ["A--B__C!!", "a-b-c"],
    ["Ab", "equipo-ab"],
    ["狼狼狼", "equipo"],
    ["Crear", "equipo-crear"],
  ])("convierte %j en %j", (name, expected) => {
    expect(slugify(name)).toBe(expected);
  });

  it("agrega el sufijo sin pasar de 50 caracteres", () => {
    expect(slugify("Lobos", "x7k2")).toBe("lobos-x7k2");
    const long = slugify("a ".repeat(40), "x7k2");
    expect(long.length).toBeLessThanOrEqual(50);
    expect(long).toMatch(/-x7k2$/);
    expect(long).toMatch(SLUG_CHECK);
  });

  it.each(["Lobos", "狼", "---", "a", "ß", "Crear", "x".repeat(200)])(
    "siempre cumple la regla de la base: %j",
    (name) => {
      const slug = slugify(name);
      expect(slug).toMatch(SLUG_CHECK);
      expect(slug.length).toBeGreaterThanOrEqual(3);
      expect(slug.length).toBeLessThanOrEqual(50);
    },
  );
});
