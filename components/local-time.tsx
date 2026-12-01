"use client";

import { useState, useSyncExternalStore } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FALLBACK_TIME_ZONE_LABEL,
  formatDate,
  formatDateTime,
  formatShortDateTime,
  formatTime,
  parseLocalDateTime,
  timeZoneLabel,
  toLocalDateTime,
} from "@/lib/tournaments/dates";

const subscribe = () => () => {};

/**
 * La zona horaria del dispositivo; null en el servidor y durante la
 * hidratación, que se dibujan con la del centro de México.
 */
export function useTimeZone(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => null,
  );
}

/** Día y hora en la zona de quien mira, con la zona escrita. */
export function LocalDateTime({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return (
    <time dateTime={iso}>
      {timeZone
        ? `${formatDateTime(iso, timeZone)} (tu hora, ${timeZoneLabel(iso, timeZone)})`
        : `${formatDateTime(iso)} (${FALLBACK_TIME_ZONE_LABEL})`}
    </time>
  );
}

/** "sáb 12 dic · 18:30" en la zona de quien mira, sin escribir la zona. */
export function LocalShortDateTime({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return <time dateTime={iso}>{formatShortDateTime(iso, timeZone ?? undefined)}</time>;
}

/** Inicio y, si hay franja, su fin: "… a las 18:00 – 19:00 (tu hora, GMT-6)". */
export function LocalTimeRange({ start, end }: { start: string; end: string | null }) {
  const timeZone = useTimeZone();
  const zone = timeZone ?? undefined;
  const until = end ? ` – ${formatTime(end, zone)}` : "";
  return (
    <time dateTime={start}>
      {formatDateTime(start, zone)}
      {until}{" "}
      {timeZone
        ? `(tu hora, ${timeZoneLabel(start, timeZone)})`
        : `(${FALLBACK_TIME_ZONE_LABEL})`}
    </time>
  );
}

/** La zona del dispositivo, para un formulario GET que filtra por día. */
export function TimeZoneInput() {
  const timeZone = useTimeZone();
  return <input type="hidden" name="zona" value={timeZone ?? ""} />;
}

/** Solo el día, en la zona de quien mira. */
export function LocalDate({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return <time dateTime={iso}>{formatDate(iso, timeZone ?? undefined)}</time>;
}

/**
 * Fecha y hora en la zona de quien escribe. El campo visible no se envía: lo
 * que llega al servidor es el instante en UTC, en un campo oculto con `name`.
 */
export function DateTimeField({
  name,
  id = name,
  label,
  defaultIso,
  optional = false,
}: {
  name: string;
  /** Si hay dos formularios con el mismo campo en la página. */
  id?: string;
  label: string;
  defaultIso?: string;
  /** Si puede quedar vacío. */
  optional?: boolean;
}) {
  const timeZone = useTimeZone();
  const [iso, setIso] = useState(defaultIso ?? "");
  const zone = timeZone ?? undefined;
  const hintId = `${id}-zona`;

  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        // Al conocer la zona se vuelve a crear con la hora de esa zona.
        key={timeZone ?? "servidor"}
        id={id}
        type="datetime-local"
        required={!optional}
        aria-describedby={hintId}
        defaultValue={defaultIso ? toLocalDateTime(defaultIso, zone) : undefined}
        onChange={(event) =>
          setIso(parseLocalDateTime(event.target.value, zone) ?? "")
        }
      />
      <p id={hintId} className="text-xs text-muted-foreground">
        {timeZone
          ? `En tu hora (${timeZoneLabel(iso || new Date().toISOString(), timeZone)}).`
          : `En ${FALLBACK_TIME_ZONE_LABEL}.`}
      </p>
      <input type="hidden" name={name} value={iso} />
    </div>
  );
}
