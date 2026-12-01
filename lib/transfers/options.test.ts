import { describe, expect, it } from "vitest";
import { adSchema, listingSchema, splitLinks } from "@/lib/transfers/options";

function form(entries: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    for (const item of [value].flat()) data.append(key, item);
  }
  return data;
}

describe("adSchema", () => {
  const read = (data: FormData) =>
    adSchema.safeParse({
      equipo_id: data.get("equipo_id"),
      roles: data.getAll("roles"),
      servidores: data.getAll("servidores"),
      rango_min_id: data.get("rango_min_id"),
      rango_max_id: data.get("rango_max_id"),
      idiomas: data.getAll("idiomas"),
      descripcion: data.get("descripcion"),
    });

  it("lee el anuncio", () => {
    expect(
      read(
        form({
          equipo_id: "7",
          roles: ["top", "coach"],
          servidores: ["LAN"],
          rango_min_id: "10",
          rango_max_id: "",
          idiomas: ["es"],
          descripcion: "  Buscamos top  ",
        }),
      ).data,
    ).toEqual({
      equipo_id: 7,
      roles: ["top", "coach"],
      servidores: ["LAN"],
      rango_min_id: 10,
      rango_max_id: null,
      idiomas: ["es"],
      descripcion: "Buscamos top",
    });
  });

  it.each([
    [{ roles: [] }, "Elige al menos un rol."],
    [{ servidores: [] }, "Elige al menos un servidor."],
    [{ descripcion: " " }, "Escribe qué buscan."],
    [{ rango_min_id: "14", rango_max_id: "10" }, "El rango mínimo no puede ser mayor que el máximo."],
  ])("rechaza %o", (change, message) => {
    const base = {
      equipo_id: "7",
      roles: ["top"],
      servidores: ["LAN"],
      rango_min_id: "",
      rango_max_id: "",
      idiomas: [],
      descripcion: "Buscamos top",
    };
    expect(read(form({ ...base, ...change })).error?.issues[0].message).toBe(message);
  });
});

describe("listingSchema", () => {
  it("toma los roles en orden de prioridad y quita los vacíos", () => {
    expect(
      listingSchema.parse({
        roles: ["jungla", "", "top"],
        servidores: ["LAN", "NA"],
        disponibilidad: ["noche"],
        nota: "",
      }),
    ).toEqual({
      roles: ["jungla", "top"],
      servidores: ["LAN", "NA"],
      disponibilidad: ["noche"],
      nota: null,
    });
  });

  it("no repite roles", () => {
    expect(
      listingSchema.safeParse({
        roles: ["top", "top"],
        servidores: ["LAN"],
        disponibilidad: [],
        nota: "",
      }).error?.issues[0].message,
    ).toBe("No repitas roles.");
  });
});

describe("splitLinks", () => {
  it("separa los enlaces http y https del texto", () => {
    expect(splitLinks("Únete: https://discord.gg/abc. O escribe.")).toEqual([
      { text: "Únete: " },
      { text: "https://discord.gg/abc", href: "https://discord.gg/abc" },
      { text: ". O escribe." },
    ]);
  });

  it("no convierte otros esquemas", () => {
    expect(splitLinks("javascript:alert(1) y ftp://x")).toEqual([
      { text: "javascript:alert(1) y ftp://x" },
    ]);
  });
});
