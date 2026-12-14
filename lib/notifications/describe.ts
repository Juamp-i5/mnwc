import { formatCompactDateTime } from "@/lib/tournaments/dates";
import { formatMoney } from "@/lib/tournaments/format";
import { TRANSFER_ROLES, type TransferRole } from "@/lib/transfers/options";

const HREFS = {
  riot_vinculada: "/perfil/riot",
  riot_fallida: "/perfil/riot",
  invitacion_equipo: "/equipos",
  inscripcion_torneo: "/torneos",
  scrim_tomada: "/scrims",
  scrim_confirmada: "/scrims",
  scrim_rechazada: "/scrims",
  scrim_cancelada: "/scrims",
  partido_listo: "/torneos",
  resultado_reportado: "/torneos",
  partido_en_revision: "/torneos",
  partido_resuelto: "/torneos",
  partido_apelado: "/torneos",
  partido_apelacion_resuelta: "/torneos",
  premio_pagado: "/torneos",
  duo_postulacion: "/duo/publicar",
  duo_aceptada: "/duo",
  duo_rechazada: "/duo",
  ticket_nuevo: "/soporte",
  ticket_respondido: "/soporte",
  ticket_cerrado: "/soporte",
  fichaje_postulacion: "/equipos",
  fichaje_aceptada: "/equipos",
  fichaje_rechazada: "/fichajes",
} as const;

export type NotificationType = keyof typeof HREFS;

export const NOTIFICATION_TYPES = Object.keys(HREFS) as NotificationType[];

/**
 * Lo que sigue a la ruta base: el slug del torneo o del equipo, el id de la
 * scrim, "<slug>/partidos/<id>" o "<slug>/editar". Llega del navegador, así
 * que se valida.
 */
export const REF_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*(\/partidos\/[1-9]\d*|\/editar)?$/;

/** Dónde se atiende. */
export function notificationHref(type: NotificationType, ref?: string) {
  return ref ? `${HREFS[type]}/${ref}` : HREFS[type];
}

export type ScrimNotificationType = Extract<NotificationType, `scrim_${string}`>;

export function isScrimNotification(
  type: NotificationType,
): type is ScrimNotificationType {
  return type.startsWith("scrim_");
}

const SCRIM_TEXTS = {
  scrim_tomada: {
    text: (_host: string, date: string) =>
      `Aceptaron tu scrim del ${date}. Confírmala o recházala.`,
    fallback: "Aceptaron una de tus scrims.",
  },
  scrim_confirmada: {
    text: (host: string, date: string) =>
      `${host} confirmó la scrim del ${date}. Ya puedes ver su Discord.`,
    fallback: "Confirmaron una scrim que aceptaste.",
  },
  scrim_rechazada: {
    text: (host: string, date: string) =>
      `${host} rechazó tu solicitud para la scrim del ${date}.`,
    fallback: "Rechazaron una scrim que aceptaste.",
  },
  scrim_cancelada: {
    text: (host: string, date: string) =>
      `Se canceló la scrim de ${host} del ${date}.`,
    fallback: "Se canceló una de tus scrims.",
  },
} satisfies Record<
  ScrimNotificationType,
  { text: (host: string, date: string) => string; fallback: string }
>;

export type DuoNotificationType = Extract<NotificationType, `duo_${string}`>;

/** player: el otro jugador; null si ya no se puede ver. */
const DUO_TEXTS = {
  duo_postulacion: {
    text: (player: string) => `${player} se postuló a tu anuncio de duo.`,
    fallback: "Alguien se postuló a tu anuncio de duo.",
  },
  duo_aceptada: {
    text: (player: string) =>
      `${player} aceptó tu postulación de duo. Ya puedes ver su contacto.`,
    fallback: "Aceptaron una de tus postulaciones de duo.",
  },
  duo_rechazada: {
    text: (player: string) => `${player} rechazó tu postulación de duo.`,
    fallback: "Rechazaron una de tus postulaciones de duo.",
  },
} satisfies Record<
  DuoNotificationType,
  { text: (player: string) => string; fallback: string }
>;

export function isDuoNotification(type: NotificationType): type is DuoNotificationType {
  return type.startsWith("duo_");
}

export type TicketNotificationType = Extract<NotificationType, `ticket_${string}`>;

/** subject: el asunto del ticket; null si ya no se puede ver. */
const TICKET_TEXTS = {
  ticket_nuevo: {
    text: (subject: string) => `Nuevo ticket de soporte: «${subject}».`,
    fallback: "Llegó un ticket de soporte.",
  },
  ticket_respondido: {
    text: (subject: string) => `Un admin respondió tu ticket «${subject}».`,
    fallback: "Un admin respondió uno de tus tickets.",
  },
  ticket_cerrado: {
    text: (subject: string) => `Un admin cerró tu ticket «${subject}».`,
    fallback: "Un admin cerró uno de tus tickets.",
  },
} satisfies Record<
  TicketNotificationType,
  { text: (subject: string) => string; fallback: string }
>;

export function isTicketNotification(type: NotificationType): type is TicketNotificationType {
  return type.startsWith("ticket_");
}

export type TransferNotificationType = Extract<NotificationType, `fichaje_${string}`>;

type Application = { player: string; team: string; role: TransferRole };

/** application: null si ya no se puede ver la postulación. */
const TRANSFER_TEXTS = {
  fichaje_postulacion: {
    text: ({ player, team, role }: Application) =>
      `${player} se postuló a ${team} como ${TRANSFER_ROLES[role]}.`,
    fallback: "Alguien se postuló a uno de tus equipos.",
  },
  fichaje_aceptada: {
    text: ({ team }: Application) => `${team} aceptó tu postulación. Ya estás en el equipo.`,
    fallback: "Aceptaron una de tus postulaciones.",
  },
  fichaje_rechazada: {
    text: ({ team }: Application) => `${team} rechazó tu postulación.`,
    fallback: "Rechazaron una de tus postulaciones.",
  },
} satisfies Record<
  TransferNotificationType,
  { text: (application: Application) => string; fallback: string }
>;

export function isTransferNotification(
  type: NotificationType,
): type is TransferNotificationType {
  return type.startsWith("fichaje_");
}

export type MatchNotificationType = Exclude<
  NotificationType,
  | ScrimNotificationType
  | "riot_vinculada"
  | "riot_fallida"
  | "invitacion_equipo"
  | "inscripcion_torneo"
  | "premio_pagado"
  | DuoNotificationType
  | TicketNotificationType
  | TransferNotificationType
>;

const MATCH_TEXTS = {
  partido_listo: {
    text: (match: string) => `${match} está listo. Tienen 15 minutos para empezar.`,
    fallback: "Uno de tus partidos está listo.",
  },
  resultado_reportado: {
    text: (match: string) => `Tu rival reportó ${match}. Reporta tu resultado.`,
    fallback: "Tu rival reportó un partido. Reporta tu resultado.",
  },
  partido_en_revision: {
    text: (match: string) => `${match} necesita que un admin lo revise.`,
    fallback: "Un partido necesita que un admin lo revise.",
  },
  partido_resuelto: {
    text: (match: string) => `Un admin resolvió ${match}.`,
    fallback: "Un admin resolvió uno de tus partidos.",
  },
  partido_apelado: {
    text: (match: string) => `Apelaron ${match}. Revisa la apelación.`,
    fallback: "Apelaron un partido. Revisa la apelación.",
  },
  partido_apelacion_resuelta: {
    text: (match: string) => `Un admin respondió tu apelación de ${match}.`,
    fallback: "Un admin respondió una de tus apelaciones.",
  },
} satisfies Record<
  MatchNotificationType,
  { text: (match: string) => string; fallback: string }
>;

export function isMatchNotification(
  type: NotificationType,
): type is MatchNotificationType {
  return Object.hasOwn(MATCH_TEXTS, type);
}

const INVITATION_STATUSES = {
  pendiente: "Pendiente de responder",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  cancelada: "Cancelada",
} as const;

export type InvitationStatus = keyof typeof INVITATION_STATUSES;

const REGISTRATION_STATUSES = {
  confirmada: "Inscripción confirmada",
  cancelada: "Inscripción cancelada",
  liberado: "Ya no estás en la inscripción",
} as const;

export type NotificationContent =
  | { type: "riot_vinculada" | "riot_fallida"; riotId: string }
  | {
      type: "invitacion_equipo";
      team: string;
      invitationStatus: InvitationStatus;
    }
  | {
      type: "inscripcion_torneo";
      team: string;
      tournament: string;
      ref: string;
      registrationStatus: keyof typeof REGISTRATION_STATUSES;
    }
  // scrim es null si quien la recibió ya no puede ver la scrim.
  | {
      type: ScrimNotificationType;
      scrim: { id: number; host: string; startsAt: string } | null;
      ref?: string;
    }
  | {
      type: MatchNotificationType;
      match: {
        tournament: string;
        teams: [string | null, string | null];
      } | null;
      ref?: string;
    }
  | { type: DuoNotificationType; player: string | null }
  | { type: TransferNotificationType; application: Application | null; ref?: string }
  | { type: TicketNotificationType; subject: string | null; ref?: string }
  // prize es null si ya no puede ver el pago.
  | {
      type: "premio_pagado";
      prize: { tournament: string; amount: number } | null;
      ref?: string;
    };

/** timeZone: la del dispositivo, para las fechas; sin ella, la del centro de México. */
export function describeNotification(
  content: NotificationContent,
  timeZone?: string,
): {
  text: string;
  status: string | null;
} {
  switch (content.type) {
    case "riot_vinculada":
      return {
        text: `Tu cuenta ${content.riotId} quedó vinculada. Ya puedes cambiar tu ícono.`,
        status: null,
      };
    case "riot_fallida":
      return {
        text: `No se pudo vincular ${content.riotId}: no pudimos confirmar el ícono a tiempo. Ya puedes cambiarlo.`,
        status: null,
      };
    case "invitacion_equipo":
      return {
        text: `Te invitaron al equipo ${content.team}.`,
        status: INVITATION_STATUSES[content.invitationStatus],
      };
    case "inscripcion_torneo":
      return {
        text: `${content.team} te inscribió en el torneo ${content.tournament}.`,
        status: REGISTRATION_STATUSES[content.registrationStatus],
      };
    case "premio_pagado":
      return {
        text: content.prize
          ? `Se pagó tu premio de ${formatMoney(content.prize.amount)} en ${content.prize.tournament}. El comprobante está en el torneo.`
          : "Se pagó uno de tus premios.",
        status: null,
      };
    case "duo_postulacion":
    case "duo_aceptada":
    case "duo_rechazada": {
      const { text, fallback } = DUO_TEXTS[content.type];
      return { text: content.player ? text(content.player) : fallback, status: null };
    }
    case "fichaje_postulacion":
    case "fichaje_aceptada":
    case "fichaje_rechazada": {
      const { text, fallback } = TRANSFER_TEXTS[content.type];
      return {
        text: content.application ? text(content.application) : fallback,
        status: null,
      };
    }
    case "ticket_nuevo":
    case "ticket_respondido":
    case "ticket_cerrado": {
      const { text, fallback } = TICKET_TEXTS[content.type];
      return { text: content.subject ? text(content.subject) : fallback, status: null };
    }
    case "partido_listo":
    case "resultado_reportado":
    case "partido_en_revision":
    case "partido_resuelto":
    case "partido_apelado":
    case "partido_apelacion_resuelta": {
      const { text, fallback } = MATCH_TEXTS[content.type];
      const { match } = content;
      if (!match) return { text: fallback, status: null };
      const [a, b] = match.teams.map((team) => team ?? "Por definir");
      return { text: text(`${a} contra ${b} en ${match.tournament}`), status: null };
    }
    default: {
      const { text, fallback } = SCRIM_TEXTS[content.type];
      const { scrim } = content;
      return {
        text: scrim
          ? text(scrim.host, formatCompactDateTime(scrim.startsAt, timeZone))
          : fallback,
        status: null,
      };
    }
  }
}

const UNITS = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
] as const;

const relativeTime = new Intl.RelativeTimeFormat("es");

export function formatElapsed(from: Date, now: Date) {
  const seconds = (now.getTime() - from.getTime()) / 1000;
  for (const [unit, size] of UNITS) {
    if (seconds >= size) {
      return relativeTime.format(-Math.floor(seconds / size), unit);
    }
  }
  return "hace un momento";
}
