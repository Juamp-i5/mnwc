// Aparte de schemas.ts para que el navegador no cargue Zod.

/** Duraciones de un evento de equipo, en minutos; la base acepta hasta 12 horas. */
export const EVENT_DURATIONS = {
  30: "30 minutos",
  60: "1 hora",
  90: "1 hora y media",
  120: "2 horas",
  180: "3 horas",
  240: "4 horas",
  360: "6 horas",
} as const;

/** Los de bloques_disponibilidad_estado_ck. */
export const AVAILABILITY_STATES = {
  disponible: "Disponible",
  quizas: "Quizás",
  ocupado: "Ocupado",
} as const;

export type AvailabilityState = keyof typeof AVAILABILITY_STATES;

/** Duraciones de un bloque de disponibilidad, en minutos; la base acepta hasta 24 horas. */
export const BLOCK_DURATIONS = {
  60: "1 hora",
  120: "2 horas",
  180: "3 horas",
  240: "4 horas",
  360: "6 horas",
  480: "8 horas",
  720: "12 horas",
} as const;
