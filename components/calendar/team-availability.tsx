"use client";

import { formatDay, STATE_COLORS } from "@/components/calendar/week-view";
import { useTimeZone } from "@/components/local-time";
import { AVAILABILITY_STATES, type AvailabilityState } from "@/lib/calendar/options";
import { type AvailabilityBlock } from "@/lib/calendar/queries";
import { groupByDay } from "@/lib/calendar/week";
import { FALLBACK_TIME_ZONE, formatTime } from "@/lib/tournaments/dates";
import { cn } from "@/lib/utils";

function Legend() {
  return (
    <ul aria-label="Colores" className="flex flex-wrap gap-4 text-xs text-muted-foreground">
      {(Object.keys(AVAILABILITY_STATES) as AvailabilityState[]).map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <span aria-hidden className={cn("size-2.5 rounded-full", STATE_COLORS[state])} />
          {AVAILABILITY_STATES[state]}
        </li>
      ))}
    </ul>
  );
}

/** Quién puede jugar cada día de la semana, en la hora de quien mira. */
export function TeamAvailability({
  members,
  blocks,
  days,
}: {
  members: { userId: string; username: string }[];
  blocks: AvailabilityBlock[];
  days: string[];
}) {
  const zone = useTimeZone() ?? FALLBACK_TIME_ZONE;

  return (
    <div className="grid gap-3">
      <Legend />
      {/* Se desplaza de lado en pantallas angostas: con teclado también. */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabla de disponibilidad"
        className="overflow-x-auto rounded-xl border bg-card"
      >
        <table className="w-full min-w-[56rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2.5 font-medium">
                Jugador
              </th>
              {days.map((day) => (
                <th key={day} scope="col" className="px-2 py-2.5 font-medium">
                  {formatDay(day)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map(({ userId, username }) => {
              const groups = groupByDay(
                blocks.filter((block) => block.userId === userId),
                days,
                zone,
              );
              return (
                <tr key={userId} className="border-t align-top">
                  <th scope="row" className="px-4 py-3 text-left font-semibold [overflow-wrap:anywhere]">
                    {username}
                  </th>
                  {days.map((day) => {
                    const dayBlocks = groups.get(day) ?? [];
                    return (
                      <td key={day} className="px-2 py-3">
                        {dayBlocks.length === 0 ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          <ul className="grid gap-1">
                            {dayBlocks.map((block) => (
                              <li
                                key={block.id}
                                title={block.note ?? undefined}
                                className="flex items-center gap-1.5 whitespace-nowrap text-xs"
                              >
                                <span
                                  aria-hidden
                                  className={cn("size-2 shrink-0 rounded-full", STATE_COLORS[block.state])}
                                />
                                {formatTime(block.startsAt, zone)}–{formatTime(block.endsAt, zone)}
                                <span className="sr-only">: {AVAILABILITY_STATES[block.state]}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
