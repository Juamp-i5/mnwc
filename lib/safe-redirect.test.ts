import { describe, expect, it } from "vitest";
import { getSafeRedirectPath } from "@/lib/safe-redirect";

const ORIGIN = "https://mnwc.test";

describe("getSafeRedirectPath", () => {
  it.each([
    ["/perfil", "/perfil"],
    ["/perfil?a=1#b", "/perfil?a=1#b"],
    ["perfil", "/perfil"],
    [`${ORIGIN}/perfil`, "/perfil"],
  ])("conserva el destino interno %j", (next, expected) => {
    expect(getSafeRedirectPath(next, ORIGIN)).toBe(expected);
  });

  it.each([
    "https://evil.test",
    "http://mnwc.test/perfil",
    "https://mnwc.test:8443/perfil",
    "https://mnwc.test@evil.test",
    "https://mnwc.test.evil.test",
    "//evil.test",
    "///evil.test",
    String.raw`/\evil.test`,
    String.raw`\\evil.test`,
    "/\t/evil.test",
    "/.//evil.test",
    "/x/..//evil.test",
    String.raw`/.\\evil.test`,
    "javascript:alert(1)",
    "data:text/html,hola",
    "http://",
  ])("descarta el destino externo %j", (next) => {
    expect(getSafeRedirectPath(next, ORIGIN, "/inicio")).toBe("/inicio");
  });

  it.each([null, "", new File([], "x")])("usa el destino por defecto con %j", (next) => {
    expect(getSafeRedirectPath(next, ORIGIN, "/inicio")).toBe("/inicio");
    expect(getSafeRedirectPath(next, ORIGIN)).toBe("/");
  });
});
