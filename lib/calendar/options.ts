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
