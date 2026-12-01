import { describe, expect, it } from "vitest";
import { parseTeamDetails } from "@/lib/teams/details";

function form(entries: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    for (const item of [value].flat()) data.append(key, item);
  }
  return data;
}

describe("parseTeamDetails", () => {
  it("pasa el tag a mayúsculas y lee el enfoque y las redes", () => {
    expect(
      parseTeamDetails(
        form({
          equipo_id: "7",
          tag: " lob ",
          enfoque: "academia",
          servidores: ["EUW", "NA", "EUW"],
          twitch: "@lobos",
        }),
      ),
    ).toEqual({
      data: {
        teamId: 7,
        tag: "LOB",
        focus: "academia",
        servers: ["EUW", "NA"],
        links: {
          twitch: "lobos",
          youtube: "",
          kick: "",
          x: "",
          tiktok: "",
          instagram: "",
        },
      },
    });
  });

  it("un tag vacío se quita", () => {
    expect(
      parseTeamDetails(
        form({ equipo_id: "7", tag: "", enfoque: "colegial", servidores: "LAN" }),
      ).data
        ?.tag,
    ).toBe("");
  });

  it.each([
    [{ tag: "LOBOS" }, "El tag tiene de 2 a 4 letras o números."],
    [{ tag: "L" }, "El tag tiene de 2 a 4 letras o números."],
    [{ tag: "LÓ" }, "El tag tiene de 2 a 4 letras o números."],
    [{ enfoque: "pro" }, "Elige el enfoque del equipo."],
    [{ x: "https://x.com/lobos" }, "Escribe solo el usuario de X, sin el enlace."],
    [{ equipo_id: "abc" }, "Equipo inválido."],
    [{ servidores: "XX" }, "Elige servidores de la lista."],
    [{ servidores: [] }, "Elige al menos un servidor."],
  ])("rechaza %o", (change, message) => {
    expect(
      parseTeamDetails(
        form({
          equipo_id: "7",
          tag: "LOB",
          enfoque: "competitivo",
          servidores: "LAN",
          ...change,
        }),
      ),
    ).toEqual({ error: message });
  });
});
