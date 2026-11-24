const HREFS = {
  riot_vinculada: "/perfil/riot",
  riot_fallida: "/perfil/riot",
  invitacion_equipo: "/equipos",
  inscripcion_torneo: "/torneos",
} as const;

export type NotificationType = keyof typeof HREFS;

export const NOTIFICATION_TYPES = Object.keys(HREFS) as NotificationType[];

/** Dónde se atiende. El slug es el del torneo. */
export function notificationHref(type: NotificationType, slug?: string) {
  return slug ? `${HREFS[type]}/${slug}` : HREFS[type];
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
      slug: string;
      registrationStatus: keyof typeof REGISTRATION_STATUSES;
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
