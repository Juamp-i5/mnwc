// Las fechas se guardan en UTC y se muestran y capturan en la zona horaria
// del dispositivo de quien mira (decidido con Carlos, 30 nov 2026). Antes de
// conocerla (en el servidor), se usa la del centro de México.
export const FALLBACK_TIME_ZONE = "America/Mexico_City";

export const FALLBACK_TIME_ZONE_LABEL = "hora del centro de México";

const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

// Crear un formateador es caro: se guarda uno por zona y estilo.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string, options: Intl.DateTimeFormatOptions) {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  let value = formatters.get(key);
  if (!value) {
    value = new Intl.DateTimeFormat("es-MX", { ...options, timeZone });
    formatters.set(key, value);
  }
  return value;
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value === "") return false;
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Año, mes, día, hora y minuto que marca el reloj de esa zona en ese instante. */
function wallClock(ms: number, timeZone: string) {
  const parts = formatter(timeZone, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

/** Cuánto va adelantada esa zona respecto de UTC en ese instante, en ms. */
function offsetMs(ms: number, timeZone: string) {
  const { year, month, day, hour, minute } = wallClock(ms, timeZone);
  const asUtc = Date.UTC(year, month - 1, day, hour, minute);
  return asUtc - Math.floor(ms / 60_000) * 60_000;
}

/** De una fecha de la base a lo que usa un campo datetime-local en esa zona. */
export function toLocalDateTime(iso: string, timeZone = FALLBACK_TIME_ZONE): string {
  const { year, month, day, hour, minute } = wallClock(Date.parse(iso), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}

/**
 * De un campo datetime-local en esa zona a UTC; null si esa hora no existe
 * (un 31 de febrero, o la hora que se salta al cambiar de horario).
 */
export function parseLocalDateTime(
  value: string,
  timeZone = FALLBACK_TIME_ZONE,
): string | null {
  const match = LOCAL_PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  if (Number.isNaN(guess)) return null;

  // Dos pasos: el desfase puede cambiar justo entre la suposición y el resultado.
  let ms = guess - offsetMs(guess, timeZone);
  ms = guess - offsetMs(ms, timeZone);

  const iso = new Date(ms).toISOString();
  return toLocalDateTime(iso, timeZone) === value ? iso : null;
}

export function formatDate(iso: string, timeZone = FALLBACK_TIME_ZONE): string {
  return formatter(timeZone, { dateStyle: "medium" }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone = FALLBACK_TIME_ZONE): string {
  return formatter(timeZone, {
    dateStyle: "long",
    timeStyle: "short",
    hourCycle: "h23",
  }).format(new Date(iso));
}

/** Solo la hora: "19:00". Para el fin de una franja. */
export function formatTime(iso: string, timeZone = FALLBACK_TIME_ZONE): string {
  return formatter(timeZone, { timeStyle: "short", hourCycle: "h23" }).format(new Date(iso));
}

/** "sáb 13 dic · 18:00": día y hora en poco espacio, para la barra de partidos. */
export function formatShortDateTime(iso: string, timeZone = FALLBACK_TIME_ZONE): string {
  const parts = formatter(timeZone, { weekday: "short", day: "numeric", month: "short" })
    .formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value.replace(".", "") ?? "";
  return `${part("weekday")} ${part("day")} ${part("month")} · ${formatTime(iso, timeZone)}`;
}

/** "GMT-6", "GMT+5:30" o "GMT+0": la zona de quien mira, en ese instante. */
export function timeZoneLabel(iso: string, timeZone: string): string {
  const parts = formatter(timeZone, { timeZoneName: "shortOffset" }).formatToParts(
    new Date(iso),
  );
  return parts.find((p) => p.type === "timeZoneName")?.value ?? timeZone;
}

/** "13 dic", o "20 ene 2027" si no es del año de hoy. */
export function formatCompactDate(
  iso: string,
  timeZone = FALLBACK_TIME_ZONE,
  now = new Date(),
): string {
  const parts = formatter(timeZone, { day: "numeric", month: "short", year: "numeric" })
    .formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value.replace(".", "") ?? "";
  const thisYear = formatter(timeZone, { year: "numeric" }).format(now);
  const year = part("year");
  return `${part("day")} ${part("month")}${year === thisYear ? "" : ` ${year}`}`;
}

/** "13 dic · 18:00 GMT-6": la forma de escribir una fecha con hora en todo el sitio. */
export function formatCompactDateTime(
  iso: string,
  timeZone = FALLBACK_TIME_ZONE,
  now = new Date(),
): string {
  return formatCompactRange(iso, null, timeZone, now);
}

/** "13 dic · 18:00–19:00 GMT-6"; sin fin, como formatCompactDateTime. */
export function formatCompactRange(
  start: string,
  end: string | null,
  timeZone = FALLBACK_TIME_ZONE,
  now = new Date(),
): string {
  const until = end ? `–${formatTime(end, timeZone)}` : "";
  return `${formatCompactDate(start, timeZone, now)} · ${formatTime(start, timeZone)}${until} ${timeZoneLabel(start, timeZone)}`;
}
