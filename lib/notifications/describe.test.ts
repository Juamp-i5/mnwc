import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  describeNotification,
  formatElapsed,
  notificationHref,
  REF_PATTERN,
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
        ref: "copa",
        registrationStatus,
      }),
    ).toEqual({ text: "Lobos te inscribió en el torneo Copa.", status });
  });
});

describe("describeNotification de una scrim", () => {
  // 20:00 del 5 de diciembre en el centro de México.
  const scrim = { id: 3, host: "Lobos", startsAt: "2026-12-06T02:00:00Z" };
  const date = "5 dic · 20:00 GMT-6";
  // El año solo se escribe si no es el actual.
  beforeAll(() => vi.useFakeTimers({ now: new Date("2026-12-01T12:00:00Z") }));
  afterAll(() => vi.useRealTimers());

  it.each([
    ["scrim_tomada", `Aceptaron tu scrim del ${date}. Confírmala o recházala.`],
    ["scrim_confirmada", `Lobos confirmó la scrim del ${date}. Ya puedes ver su Discord.`],
    ["scrim_rechazada", `Lobos rechazó tu solicitud para la scrim del ${date}.`],
    ["scrim_cancelada", `Se canceló la scrim de Lobos del ${date}.`],
  ] as const)("%s", (type, text) => {
    expect(describeNotification({ type, scrim, ref: "3" })).toEqual({
      text,
      status: null,
    });
  });

  it.each([
    ["scrim_tomada", "Aceptaron una de tus scrims."],
    ["scrim_confirmada", "Confirmaron una scrim que aceptaste."],
    ["scrim_rechazada", "Rechazaron una scrim que aceptaste."],
    ["scrim_cancelada", "Se canceló una de tus scrims."],
  ] as const)("%s sin la scrim, que ya no puede ver", (type, text) => {
    expect(describeNotification({ type, scrim: null })).toEqual({
      text,
      status: null,
    });
  });
});

describe("describeNotification de un premio", () => {
  it("dice cuánto y de qué torneo", () => {
    expect(
      describeNotification({
        type: "premio_pagado",
        prize: { tournament: "Copa", amount: 10000 },
        ref: "copa",
      }).text,
    ).toMatch(/^Se pagó tu premio de USD\s100\.00 en Copa\. El comprobante está en el torneo\.$/);
  });

  it("sin el premio, un texto general", () => {
    expect(describeNotification({ type: "premio_pagado", prize: null }).text).toBe(
      "Se pagó uno de tus premios.",
    );
  });
});

describe("describeNotification de un partido", () => {
  const match = { tournament: "Copa", teams: ["Lobos", "Osos"] as [string, string] };

  it.each([
    ["partido_listo", "Lobos contra Osos en Copa está listo. Tienen 15 minutos para empezar."],
    ["resultado_reportado", "Tu rival reportó Lobos contra Osos en Copa. Reporta tu resultado."],
    ["partido_en_revision", "Lobos contra Osos en Copa necesita que un admin lo revise."],
    ["partido_resuelto", "Un admin resolvió Lobos contra Osos en Copa."],
    ["partido_apelado", "Apelaron Lobos contra Osos en Copa. Revisa la apelación."],
    [
      "partido_apelacion_resuelta",
      "Un admin respondió tu apelación de Lobos contra Osos en Copa.",
    ],
  ] as const)("%s", (type, text) => {
    expect(
      describeNotification({ type, match, ref: "copa/partidos/7" }),
    ).toEqual({ text, status: null });
  });

  it("sin el partido, un texto general", () => {
    expect(describeNotification({ type: "partido_listo", match: null })).toEqual({
      text: "Uno de tus partidos está listo.",
      status: null,
    });
  });
});

describe("describeNotification del buscador de duo", () => {
  it.each([
    ["duo_postulacion", "Ana se postuló a tu anuncio de duo."],
    ["duo_aceptada", "Ana aceptó tu postulación de duo. Ya puedes ver su contacto."],
    ["duo_rechazada", "Ana rechazó tu postulación de duo."],
  ] as const)("%s", (type, text) => {
    expect(describeNotification({ type, player: "Ana" })).toEqual({ text, status: null });
  });

  it("sin el jugador, un texto general", () => {
    expect(describeNotification({ type: "duo_aceptada", player: null }).text).toBe(
      "Aceptaron una de tus postulaciones de duo.",
    );
  });
});

describe("describeNotification de postulaciones de fichajes", () => {
  it.each([
    ["fichaje_postulacion", "Ana se postuló a Lobos como Jungla."],
    ["fichaje_aceptada", "Lobos aceptó tu postulación. Ya estás en el equipo."],
    ["fichaje_rechazada", "Lobos rechazó tu postulación."],
  ] as const)("%s", (type, text) => {
    expect(
      describeNotification({
        type,
        application: { player: "Ana", team: "Lobos", role: "jungla" },
        ref: "lobos",
      }),
    ).toEqual({ text, status: null });
  });

  it("sin la postulación, un texto general", () => {
    expect(describeNotification({ type: "fichaje_postulacion", application: null }).text).toBe(
      "Alguien se postuló a uno de tus equipos.",
    );
    expect(describeNotification({ type: "fichaje_rechazada", application: null }).text).toBe(
      "Rechazaron una de tus postulaciones.",
    );
  });
});

describe("describeNotification de soporte", () => {
  it.each([
    ["ticket_nuevo", "Nuevo ticket de soporte: «No carga el torneo»."],
    ["ticket_respondido", "Un admin respondió tu ticket «No carga el torneo»."],
    ["ticket_cerrado", "Un admin cerró tu ticket «No carga el torneo»."],
  ] as const)("%s", (type, text) => {
    expect(
      describeNotification({ type, subject: "No carga el torneo", ref: "4" }),
    ).toEqual({ text, status: null });
  });

  it("sin el ticket, un texto general", () => {
    expect(describeNotification({ type: "ticket_respondido", subject: null }).text).toBe(
      "Un admin respondió uno de tus tickets.",
    );
  });
});

describe("REF_PATTERN", () => {
  it.each(["copa", "copa-lan-2", "3", "copa/partidos/7", "lobos/editar"])("acepta %s", (ref) => {
    expect(REF_PATTERN.test(ref)).toBe(true);
  });

  it.each(["", "Copa", "copa/partidos/0", "copa/otra/7", "//evil.com", "copa/partidos/7/x", "lobos/editar/x"])(
    "rechaza %s",
    (ref) => {
      expect(REF_PATTERN.test(ref)).toBe(false);
    },
  );
});

describe("notificationHref", () => {
  it.each([
    ["riot_vinculada", undefined, "/perfil/riot"],
    ["riot_fallida", undefined, "/perfil/riot"],
    ["invitacion_equipo", undefined, "/equipos"],
    ["inscripcion_torneo", "copa", "/torneos/copa"],
    ["inscripcion_torneo", undefined, "/torneos"],
    ["scrim_tomada", "3", "/scrims/3"],
    ["scrim_cancelada", undefined, "/scrims"],
    ["partido_listo", "copa/partidos/7", "/torneos/copa/partidos/7"],
    ["partido_resuelto", undefined, "/torneos"],
    ["partido_apelado", "copa/partidos/7", "/torneos/copa/partidos/7"],
    ["premio_pagado", "copa", "/torneos/copa"],
    ["duo_postulacion", undefined, "/duo/publicar"],
    ["duo_aceptada", undefined, "/duo"],
    ["ticket_respondido", "4", "/soporte/4"],
    ["ticket_nuevo", undefined, "/soporte"],
    ["fichaje_postulacion", "lobos/editar", "/equipos/lobos/editar"],
    ["fichaje_aceptada", "lobos", "/equipos/lobos"],
    ["fichaje_rechazada", undefined, "/fichajes"],
  ] as const)("%s con %s lleva a %s", (type, ref, expected) => {
    expect(notificationHref(type, ref)).toBe(expected);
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
