"use client";

import Link from "next/link";
import { useTimeZone } from "@/components/local-time";
import { AVAILABILITY_STATES, type AvailabilityState } from "@/lib/calendar/options";
import { type CalendarItem } from "@/lib/calendar/queries";
import { groupByDay } from "@/lib/calendar/week";
import {
  FALLBACK_TIME_ZONE,
  formatTime,
  toLocalDateTime,
} from "@/lib/tournaments/dates";
import { cn } from "@/lib/utils";

const KINDS = {
  partido: { label: "Partido", color: "bg-primary" },
  scrim: { label: "Scrim", color: "bg-chart-2" },
  evento: { label: "Evento", color: "bg-chart-3" },
} as const;

export const STATE_COLORS: Record<AvailabilityState, string> = {
  disponible: "bg-available",
  quizas: "bg-maybe",
  ocupado: "bg-busy",
};

function look(item: CalendarItem) {
  if (item.kind === "disponibilidad") {
    const state = item.state ?? "disponible";
    return { label: AVAILABILITY_STATES[state], color: STATE_COLORS[state] };
  }
  return KINDS[item.kind];
}

const dayLabel = new Intl.DateTimeFormat("es-MX", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "lun 7 dic", del día escrito como 2026-12-07. */
export function formatDay(day: string) {
  return dayLabel.format(new Date(`${day}T12:00:00Z`)).replace(/\./g, "");
}

function Item({ item, zone, showTeam }: { item: CalendarItem; zone: string; showTeam: boolean }) {
  const kind = look(item);
  const time = item.endsAt
    ? `${formatTime(item.startsAt, zone)}–${formatTime(item.endsAt, zone)}`
    : formatTime(item.startsAt, zone);
  return (
    <li className="relative grid gap-0.5 overflow-hidden rounded-lg border bg-card py-2 pl-3.5 pr-2.5 text-sm">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", kind.color)} />
      <span className="text-xs text-muted-foreground">
        <time dateTime={item.startsAt}>{time}</time> · {kind.label}
      </span>
      <span className="font-semibold [overflow-wrap:anywhere]">
        {item.href ? (
          <Link href={item.href} className="hover:underline">
            {item.title}
          </Link>
        ) : (
          item.title
        )}
      </span>
      {item.detail && (
        <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.detail}</span>
      )}
      {showTeam && item.team && (
        <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.team}</span>
      )}
    </li>
  );
}

/**
 * La semana de lunes a domingo en la zona de quien mira. El servidor manda lo
 * de la semana con margen y aquí se reparte por día.
 */
export function WeekView({
  items,
  days,
  showTeam = false,
}: {
  items: CalendarItem[];
  days: string[];
  /** Con varios equipos, dice de cuál es cada cosa. */
  showTeam?: boolean;
}) {
  const timeZone = useTimeZone();
  const zone = timeZone ?? FALLBACK_TIME_ZONE;
  const groups = groupByDay(items, days, zone);
  // Solo en el navegador: el servidor no sabe qué día es para quien mira.
  const today = timeZone ? toLocalDateTime(new Date().toISOString(), zone).slice(0, 10) : null;

  return (
    <ol className="grid gap-3 md:grid-cols-7">
      {days.map((day) => {
        const dayItems = groups.get(day) ?? [];
        const isToday = day === today;
        return (
          <li
            key={day}
            aria-label={formatDay(day)}
            className={cn(
              "grid min-h-32 content-start gap-2 rounded-xl border p-2",
              isToday ? "border-primary/60 bg-primary/5" : "bg-card/40",
            )}
          >
            <p
              aria-hidden
              className={cn(
                "px-1 text-xs font-semibold uppercase tracking-wide",
                isToday ? "text-primary" : "text-muted-foreground",
              )}
            >
              {formatDay(day)}
              {isToday && " · hoy"}
            </p>
            {dayItems.length === 0 ? (
              <p className="px-1 text-xs text-muted-foreground">Libre</p>
            ) : (
              <ul className="grid gap-2">
                {dayItems.map((item) => (
                  <Item key={item.key} item={item} zone={zone} showTeam={showTeam} />
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
