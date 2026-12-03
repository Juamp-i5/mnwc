// Fechas sin hora (AAAA-MM-DD), como un cumpleaños o el fin de un contrato.
import { toLocalDateTime } from "@/lib/tournaments/dates";

const DAY = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  // La fecha no tiene hora: en UTC no cambia de día.
  timeZone: "UTC",
});

/** "20 may 2008", como las fechas cortas del sitio. */
export function formatDay(date: string): string {
  return DAY.format(new Date(`${date}T00:00:00Z`)).replaceAll(".", "");
}

/** Hoy (AAAA-MM-DD) en la zona del sitio, para edades y contratos. */
export function siteToday(): string {
  return toLocalDateTime(new Date().toISOString()).slice(0, 10);
}
