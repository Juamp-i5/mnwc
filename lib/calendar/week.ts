// Sin dependencias del servidor: semanas del calendario, de lunes a domingo.
import { toLocalDateTime } from "@/lib/tournaments/dates";

const DAY_MS = 86_400_000;
// Las zonas horarias van de UTC-12 a UTC+14.
const MARGIN_MS = 14 * 3_600_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-12-07" a medianoche UTC; null si no es una fecha real. */
function toUtc(date: string): number | null {
  const match = DATE.exec(date);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const time = Date.UTC(year, month - 1, day);
  return new Date(time).getUTCDate() === day ? time : null;
}

function toDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

function monday(time: number): string {
  // getUTCDay: 0 es domingo.
  const offset = (new Date(time).getUTCDay() + 6) % 7;
  return toDate(time - offset * DAY_MS);
}

/** El lunes de la semana pedida; sin fecha válida, el de la semana de hoy. */
export function parseWeek(param: string | undefined, today: Date): string {
  const time = param ? toUtc(param) : null;
  return monday(time ?? today.getTime());
}

export function shiftWeek(start: string, weeks: number): string {
  return toDate(toUtc(start)! + weeks * 7 * DAY_MS);
}

export function weekDays(start: string): string[] {
  const time = toUtc(start)!;
  return Array.from({ length: 7 }, (_, i) => toDate(time + i * DAY_MS));
}

/**
 * Lo que hay que pedir a la base para cubrir la semana en cualquier zona: el
 * servidor no sabe la de quien mira, así que agrega margen y el navegador
 * reparte por día.
 */
export function weekRange(start: string) {
  const time = toUtc(start)!;
  return {
    from: new Date(time - MARGIN_MS).toISOString(),
    to: new Date(time + 7 * DAY_MS + MARGIN_MS).toISOString(),
  };
}

/** Cada cosa en el día de quien mira, en orden de hora; las de otra semana se quedan fuera. */
export function groupByDay<T extends { startsAt: string }>(
  items: T[],
  days: string[],
  timeZone: string,
): Map<string, T[]> {
  const groups = new Map(days.map((day) => [day, [] as T[]]));
  for (const item of items.toSorted((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))) {
    groups.get(toLocalDateTime(item.startsAt, timeZone).slice(0, 10))?.push(item);
  }
  return groups;
}
