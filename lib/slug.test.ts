import { describe, expect, it } from "vitest";
import { insertWithSlug, slugify } from "@/lib/slug";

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
    expect(slugify(name, "equipo")).toBe(expected);
  });

  it("agrega el sufijo sin pasar de 50 caracteres", () => {
    expect(slugify("Lobos", "equipo", "x7k2")).toBe("lobos-x7k2");
    const long = slugify("a ".repeat(40), "equipo", "x7k2");
    expect(long.length).toBeLessThanOrEqual(50);
    expect(long).toMatch(/-x7k2$/);
    expect(long).toMatch(SLUG_CHECK);
  });

  it.each(["Lobos", "狼", "---", "a", "ß", "Crear", "x".repeat(200)])(
    "siempre cumple la regla de la base: %j",
    (name) => {
      const slug = slugify(name, "equipo");
      expect(slug).toMatch(SLUG_CHECK);
      expect(slug.length).toBeGreaterThanOrEqual(3);
      expect(slug.length).toBeLessThanOrEqual(50);
    },
  );
});

describe("insertWithSlug", () => {
  const options = { fallback: "torneo", constraint: "torneos_slug_uk" };
  const taken = { code: "23505", message: 'duplicate key "torneos_slug_uk"' };
  const other = { code: "P0001", message: "Otro error" };

  function attempts(...errors: (typeof taken | null)[]) {
    const slugs: string[] = [];
    const insert = async (slug: string) => {
      slugs.push(slug);
      return { error: errors[slugs.length - 1] };
    };
    return { slugs, insert };
  }

  it("usa el slug del nombre si está libre", async () => {
    const { insert } = attempts(null);
    expect(await insertWithSlug("Copa", options, insert)).toEqual({
      slug: "copa",
      error: null,
    });
  });

  it("agrega un sufijo si está ocupado", async () => {
    const { slugs, insert } = attempts(taken, null);
    const { slug, error } = await insertWithSlug("Copa", options, insert);
    expect(error).toBeNull();
    expect(slug).toMatch(/^copa-[0-9a-f]{4}$/);
    expect(slugs).toEqual(["copa", slug]);
  });

  it("no reintenta con otro error", async () => {
    const { slugs, insert } = attempts(other);
    const { error } = await insertWithSlug("Copa", options, insert);
    expect(error).toBe(other);
    expect(slugs).toHaveLength(1);
  });

  it("se rinde al tercer intento", async () => {
    const { slugs, insert } = attempts(taken, taken, taken);
    const { error } = await insertWithSlug("Copa", options, insert);
    expect(error).toBe(taken);
    expect(slugs).toHaveLength(3);
  });
});
