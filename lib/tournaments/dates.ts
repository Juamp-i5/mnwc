// Los torneos usan la hora del centro de México, que no cambia en verano.
const TIME_ZONE = "America/Mexico_City";
const OFFSET = "-06:00";
const OFFSET_MS = -6 * 60 * 60 * 1000;
const LOCAL_LENGTH = "2026-12-05T18:00".length;

const date = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: TIME_ZONE,
});

export const TIME_ZONE_LABEL = "hora del centro de México";

const dateTime = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "long",
  timeStyle: "short",
  hourCycle: "h23",
  timeZone: TIME_ZONE,
});

/** De una fecha de la base a lo que usa un campo datetime-local. */
export function toLocalDateTime(iso: string): string {
  return new Date(Date.parse(iso) + OFFSET_MS)
    .toISOString()
    .slice(0, LOCAL_LENGTH);
}

/** De un campo datetime-local a UTC; null si no es una fecha que exista. */
export function parseLocalDateTime(value: string): string | null {
  const date = new Date(`${value}:00${OFFSET}`);
  if (Number.isNaN(date.getTime())) return null;

  // Un 31 de febrero se convierte en marzo: ya no es lo que se escribió.
  const iso = date.toISOString();
  return toLocalDateTime(iso) === value ? iso : null;
}

export function formatDate(iso: string): string {
  return date.format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
