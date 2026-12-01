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
    "/scrims",
    "/scrims/1",
    "/scrims/12345",
    "/riot.txt",
    "/torneos/copa-lan/partidos/7",
    "/jugadores/Lobo_1",
    "/jugadores/lobo.rojo-2",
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
    "/scrims/",
    "/scrims/crear",
    "/scrims/0",
    "/scrims/01",
    "/scrims/1e3",
    "/scrims/abc",
    "/scrims/1/editar",
    "/scrimsx",
    "/riot.txt/x",
    "/RIOT.txt",
    "/otro.txt",
    "/torneos/copa-lan/partidos",
    "/torneos/copa-lan/partidos/0",
    "/torneos/copa-lan/partidos/7/reportar",
    "/torneos/crear/partidos/7",
    "/equipos/lobos/partidos/7",
    "/authx",
    "/admin",
    "//",
    "/jugadores",
    "/jugadores/",
    "/jugadores/ab",
    "/jugadores/lobo/equipos",
    "/jugadores/lobo%20rojo",
    `/jugadores/${"a".repeat(31)}`,
    "/jugadoresx",
  ])("%s exige sesión", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });
});
