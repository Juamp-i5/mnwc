import { describe, expect, it } from "vitest";
import { isLogoPath, logoPath, validateLogo } from "@/lib/teams/logo";

const UUID = "11111111-2222-4333-8444-555555555555";

describe("validateLogo", () => {
  it.each(["image/png", "image/jpeg", "image/webp"])("acepta %s", (type) => {
    expect(validateLogo({ type, size: 1_048_576 })).toBeUndefined();
  });

  it.each(["image/svg+xml", "image/gif", "text/html", ""])(
    "rechaza %j",
    (type) => {
      expect(validateLogo({ type, size: 10 })).toContain("PNG, JPEG o WebP");
    },
  );

  it("rechaza más de 1 MB", () => {
    expect(validateLogo({ type: "image/png", size: 1_048_577 })).toContain(
      "1 MB",
    );
  });

  it("rechaza un archivo vacío", () => {
    expect(validateLogo({ type: "image/png", size: 0 })).toContain("vacío");
  });
});

describe("logoPath", () => {
  it.each([
    ["image/png", "png"],
    ["image/jpeg", "jpg"],
    ["image/webp", "webp"],
  ])("usa la extensión de %s", (type, extension) => {
    const path = logoPath(7, type, UUID);
    expect(path).toBe(`7/${UUID}.${extension}`);
    expect(isLogoPath(7, path)).toBe(true);
  });
});

describe("isLogoPath", () => {
  it.each([
    `8/${UUID}.png`,
    `77/${UUID}.png`,
    `7/../8/${UUID}.png`,
    `7/${UUID}.svg`,
    `7/${UUID}.png.html`,
    `7/${UUID}.png\n`,
    "7/logo.png",
    `https://evil.test/7/${UUID}.png`,
    "",
  ])("rechaza %j", (path) => {
    expect(isLogoPath(7, path)).toBe(false);
  });
});
