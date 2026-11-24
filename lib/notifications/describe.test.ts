import { describe, expect, it } from "vitest";
import {
  describeNotification,
  formatElapsed,
  notificationHref,
} from "@/lib/notifications/describe";

describe("describeNotification", () => {
  it("dice que la cuenta quedó vinculada y que ya puede cambiar el ícono", () => {
    expect(
      describeNotification({ type: "riot_vinculada", riotId: "Faker#LAN" }),
    ).toEqual({
      text: "Tu cuenta Faker#LAN quedó vinculada. Ya puedes cambiar tu ícono.",
      status: null,
    });
  });

  it("dice que no se pudo vincular", () => {
    expect(
      describeNotification({ type: "riot_fallida", riotId: "Faker#LAN" }),
    ).toEqual({
      text: "No se pudo vincular Faker#LAN: no pudimos confirmar el ícono a tiempo. Ya puedes cambiarlo.",
      status: null,
    });
  });

  it.each([
    ["pendiente", "Pendiente de responder"],
    ["aceptada", "Aceptada"],
    ["rechazada", "Rechazada"],
    ["cancelada", "Cancelada"],
  ] as const)("muestra una invitación %s", (invitationStatus, status) => {
    expect(
      describeNotification({
        type: "invitacion_equipo",
        team: "Lobos",
        invitationStatus,
      }),
    ).toEqual({ text: "Te invitaron al equipo Lobos.", status });
  });
});

describe("describeNotification de una inscripción", () => {
  it.each([
    ["confirmada", "Inscripción confirmada"],
    ["cancelada", "Inscripción cancelada"],
    ["liberado", "Ya no estás en la inscripción"],
  ] as const)("muestra si está %s", (registrationStatus, status) => {
    expect(
      describeNotification({
        type: "inscripcion_torneo",
        team: "Lobos",
        tournament: "Copa",
        slug: "copa",
        registrationStatus,
      }),
    ).toEqual({ text: "Lobos te inscribió en el torneo Copa.", status });
  });
});

describe("notificationHref", () => {
  it.each([
    ["riot_vinculada", undefined, "/perfil/riot"],
    ["riot_fallida", undefined, "/perfil/riot"],
    ["invitacion_equipo", undefined, "/equipos"],
    ["inscripcion_torneo", "copa", "/torneos/copa"],
    ["inscripcion_torneo", undefined, "/torneos"],
  ] as const)("%s con %s lleva a %s", (type, slug, expected) => {
    expect(notificationHref(type, slug)).toBe(expected);
  });
});

describe("formatElapsed", () => {
  const now = new Date("2026-11-24T12:00:00Z");

  it.each([
    ["2026-11-24T12:00:05Z", "hace un momento"],
    ["2026-11-24T11:59:01Z", "hace un momento"],
    ["2026-11-24T11:59:00Z", "hace 1 minuto"],
    ["2026-11-24T11:00:01Z", "hace 59 minutos"],
    ["2026-11-24T11:00:00Z", "hace 1 hora"],
    ["2026-11-23T12:00:01Z", "hace 23 horas"],
    ["2026-11-23T12:00:00Z", "hace 1 día"],
    ["2026-08-27T12:00:00Z", "hace 89 días"],
  ])("%s es %s", (from, text) => {
    expect(formatElapsed(new Date(from), now)).toBe(text);
  });
});
