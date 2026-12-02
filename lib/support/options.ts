// Aparte de schemas.ts para que el navegador no cargue Zod.

/** Los de tickets_soporte_tipo_ck. */
export const TICKET_TYPES = {
  resena: "Reseña",
  sugerencia: "Sugerencia",
  reporte: "Reporte",
} as const;

export type TicketType = keyof typeof TICKET_TYPES;

/** Los de tickets_soporte_estado_ck, como los lee quien abrió el ticket. */
export const TICKET_STATES = {
  abierto: "Esperando a un admin",
  respondido: "Respondido",
  cerrado: "Cerrado",
} as const;

export type TicketState = keyof typeof TICKET_STATES;
