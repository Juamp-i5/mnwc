"use client";

import { useState, useSyncExternalStore } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FALLBACK_TIME_ZONE_LABEL,
  formatCompactDate,
  formatCompactDateTime,
  formatCompactRange,
  formatShortDateTime,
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

/**
 * El año de referencia: el de hoy en el navegador. Antes de conocer la zona
 * (servidor e hidratación) se usa la misma fecha, para no leer la hora al
 * dibujar en el servidor.
 */
function referenceNow(iso: string, timeZone: string | null) {
  return timeZone ? new Date() : new Date(iso);
}

/** "13 dic · 18:00 GMT-6" en la zona de quien mira. */
export function LocalDateTime({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return (
    <time dateTime={iso}>
      {formatCompactDateTime(iso, timeZone ?? undefined, referenceNow(iso, timeZone))}
    </time>
  );
}

/** "sáb 12 dic · 18:30" en la zona de quien mira, sin escribir la zona. */
export function LocalShortDateTime({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return <time dateTime={iso}>{formatShortDateTime(iso, timeZone ?? undefined)}</time>;
}

/** Inicio y, si hay franja, su fin: "13 dic · 18:00–19:00 GMT-6". */
export function LocalTimeRange({ start, end }: { start: string; end: string | null }) {
  const timeZone = useTimeZone();
  return (
    <time dateTime={start}>
      {formatCompactRange(start, end, timeZone ?? undefined, referenceNow(start, timeZone))}
    </time>
  );
}

/** La zona del dispositivo, para un formulario GET que filtra por día. */
export function TimeZoneInput() {
  const timeZone = useTimeZone();
  return <input type="hidden" name="zona" value={timeZone ?? ""} />;
}

/** Solo el día, "13 dic", en la zona de quien mira. */
export function LocalDate({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return (
    <time dateTime={iso}>
      {formatCompactDate(iso, timeZone ?? undefined, referenceNow(iso, timeZone))}
    </time>
  );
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
