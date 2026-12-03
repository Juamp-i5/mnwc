import { describe, expect, it } from "vitest";
import {
  MAX_SOCIAL_LINKS,
  parseSocialLinks,
  socialLinkList,
  socialUrl,
  SOCIAL_NETWORK_KEYS,
} from "@/lib/profile/social";

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

describe("parseSocialLinks", () => {
  it("guarda el usuario sin espacios ni arroba", () => {
    const { data } = parseSocialLinks(form({ twitch: "  lobo_1 ", tiktok: "@lobo.1" }));
    expect(data?.twitch).toBe("lobo_1");
    expect(data?.tiktok).toBe("lobo.1");
  });

  it("deja vacías las que faltan para que se quiten", () => {
    const { data } = parseSocialLinks(form({}));
    expect(SOCIAL_NETWORK_KEYS.every((network) => data?.[network] === "")).toBe(true);
  });

  it("acepta redes de otras regiones", () => {
    const { data } = parseSocialLinks(form({ bilibili: "12345678", wechat: "lobo_cn" }));
    expect(data?.bilibili).toBe("12345678");
    expect(data?.wechat).toBe("lobo_cn");
  });

  it(`permite hasta ${MAX_SOCIAL_LINKS} redes`, () => {
    const nine = Object.fromEntries(
      SOCIAL_NETWORK_KEYS.slice(0, MAX_SOCIAL_LINKS + 1).map((network) => [network, "lobo"]),
    );
    expect(parseSocialLinks(form(nine))).toEqual({
      error: `Puedes mostrar hasta ${MAX_SOCIAL_LINKS} redes.`,
    });
    const eight = Object.fromEntries(Object.entries(nine).slice(0, MAX_SOCIAL_LINKS));
    expect(parseSocialLinks(form(eight)).data).toBeDefined();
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
    ["bilibili", "https://space.bilibili.com/lobo"],
    ["chzzk", "https://chzzk.naver.com/lobo"],
  ] as const)("arma el enlace de %s", (network, url) => {
    expect(socialUrl(network, "lobo")).toBe(url);
  });

  it.each(["wechat", "qq", "line", "kakaotalk"] as const)(
    "%s no tiene enlace: se copia el usuario",
    (network) => {
      expect(socialUrl(network, "lobo")).toBeNull();
    },
  );
});

describe("socialLinkList", () => {
  it("da solo las redes con usuario, con su enlace o sin él", () => {
    const { data } = parseSocialLinks(form({ wechat: "lobo_cn", twitch: "lobo" }));
    expect(socialLinkList(data!)).toEqual([
      { network: "twitch", label: "Twitch", handle: "lobo", url: "https://www.twitch.tv/lobo" },
      { network: "wechat", label: "WeChat", handle: "lobo_cn", url: null },
    ]);
  });
});
