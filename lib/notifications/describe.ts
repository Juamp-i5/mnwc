import { formatDateTime } from "@/lib/tournaments/dates";

const HREFS = {
  riot_vinculada: "/perfil/riot",
  riot_fallida: "/perfil/riot",
  invitacion_equipo: "/equipos",
  inscripcion_torneo: "/torneos",
  scrim_tomada: "/scrims",
  scrim_confirmada: "/scrims",
  scrim_rechazada: "/scrims",
  scrim_cancelada: "/scrims",
} as const;

export type NotificationType = keyof typeof HREFS;

export const NOTIFICATION_TYPES = Object.keys(HREFS) as NotificationType[];

/** Dónde se atiende. El slug es el del torneo o el id de la scrim. */
export function notificationHref(type: NotificationType, slug?: string) {
  return slug ? `${HREFS[type]}/${slug}` : HREFS[type];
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
      slug: string;
      registrationStatus: keyof typeof REGISTRATION_STATUSES;
    }
  // scrim es null si quien la recibió ya no puede ver la scrim.
  | {
      type: ScrimNotificationType;
      scrim: { id: number; host: string; startsAt: string } | null;
      slug?: string;
    };

export function describeNotification(content: NotificationContent): {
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
    default: {
      const { text, fallback } = SCRIM_TEXTS[content.type];
      const { scrim } = content;
      return {
        text: scrim ? text(scrim.host, formatDateTime(scrim.startsAt)) : fallback,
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
