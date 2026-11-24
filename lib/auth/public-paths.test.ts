import { describe, expect, it } from "vitest";
import { isPublicPath } from "@/lib/auth/public-paths";

describe("isPublicPath", () => {
  it.each([
    "/",
    "/auth/login",
    "/auth/callback",
    "/auth/error",
    "/equipos/lobos",
    "/equipos/los-lobos-2",
    "/torneos",
    "/torneos/copa-lan",
  ])("%s es pública", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it.each([
    "/perfil",
    "/perfil/crear",
    "/perfil/riot",
    "/notificaciones",
    "/equipos",
    "/equipos/",
    "/equipos/crear",
    "/equipos/%63rear",
    "/equipos/lobos/editar",
    "/equipos/Lobos",
    "/equiposx",
    "/torneos/",
    "/torneos/crear",
    "/torneos/%63rear",
    "/torneos/copa-lan/editar",
    "/torneosx",
    "/authx",
    "/admin",
    "//",
  ])("%s exige sesión", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });
});
