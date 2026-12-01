import { describe, expect, it } from "vitest";
import { parseSocialLinks, socialUrl } from "@/lib/profile/social";

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

describe("parseSocialLinks", () => {
  it("guarda el usuario sin espacios ni arroba", () => {
    expect(
      parseSocialLinks(form({ twitch: "  lobo_1 ", tiktok: "@lobo.1" })),
    ).toEqual({
      data: {
        twitch: "lobo_1",
        youtube: "",
        kick: "",
        x: "",
        tiktok: "lobo.1",
        instagram: "",
      },
    });
  });

  it("deja vacías las que faltan para que se quiten", () => {
    expect(parseSocialLinks(form({})).data).toEqual({
      twitch: "",
      youtube: "",
      kick: "",
      x: "",
      tiktok: "",
      instagram: "",
    });
  });

  it.each([
    ["x", "https://x.com/lobo", "Escribe solo el usuario de X, sin el enlace."],
    ["kick", "kick.com/lobo", "Escribe solo el usuario de Kick, sin el enlace."],
    ["twitch", "lobo rojo", "El usuario de Twitch solo lleva letras, números, punto, guion y guion bajo."],
    ["youtube", "a".repeat(41), "El usuario de YouTube tiene hasta 40 caracteres."],
  ])("rechaza %s = %s", (network, value, message) => {
    expect(parseSocialLinks(form({ [network]: value }))).toEqual({
      error: message,
    });
  });
});

describe("socialUrl", () => {
  it.each([
    ["twitch", "https://www.twitch.tv/lobo"],
    ["youtube", "https://www.youtube.com/@lobo"],
    ["kick", "https://kick.com/lobo"],
    ["x", "https://x.com/lobo"],
    ["tiktok", "https://www.tiktok.com/@lobo"],
    ["instagram", "https://www.instagram.com/lobo"],
  ] as const)("arma el enlace de %s", (network, url) => {
    expect(socialUrl(network, "lobo")).toBe(url);
  });
});
