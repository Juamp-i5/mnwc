"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { DatePicker, useResetTo } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { timeOptions } from "@/lib/time-options";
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
 * Fecha y hora en la zona de quien escribe: el día con un calendario y la hora
 * con una lista. Lo que llega al servidor es el instante en UTC, en un campo
 * oculto con `name`.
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
  const labelId = `${id}-etiqueta`;
  const hintId = `${id}-zona`;

  return (
    <div className="grid min-w-0 content-start gap-2">
      <Label id={labelId} htmlFor={id}>
        {label}
      </Label>
      {/* Al conocer la zona se vuelve a crear con la hora de esa zona. */}
      <DateTimeInputs
        key={timeZone ?? "servidor"}
        name={name}
        id={id}
        labelId={labelId}
        hintId={hintId}
        label={label}
        defaultIso={defaultIso}
        optional={optional}
        timeZone={timeZone}
      />
    </div>
  );
}

function DateTimeInputs({
  name,
  id,
  labelId,
  hintId,
  label,
  defaultIso,
  optional,
  timeZone,
}: {
  name: string;
  id: string;
  labelId: string;
  hintId: string;
  label: string;
  defaultIso?: string;
  optional: boolean;
  timeZone: string | null;
}) {
  const zone = timeZone ?? undefined;
  const initial = defaultIso ? toLocalDateTime(defaultIso, zone) : "";
  const [day, setDay] = useState(initial.slice(0, 10));
  const [time, setTime] = useState(initial.slice(11, 16));
  const hiddenRef = useRef<HTMLInputElement>(null);
  useResetTo(hiddenRef, () => {
    setDay(initial.slice(0, 10));
    setTime(initial.slice(11, 16));
  });
  const iso = day && time ? (parseLocalDateTime(`${day}T${time}`, zone) ?? "") : "";
  const timeLabelId = `${id}-hora-etiqueta`;

  return (
    <>
      <div className="flex gap-2">
        <DatePicker
          id={id}
          labelId={labelId}
          value={day}
          onChange={setDay}
          required={!optional || Boolean(time)}
          describedBy={hintId}
          className="min-w-0 flex-1"
        />
        <span id={timeLabelId} className="sr-only">
          hora
        </span>
        <Select
          aria-labelledby={`${labelId} ${timeLabelId}`}
          aria-describedby={hintId}
          required={!optional || Boolean(day)}
          value={time}
          onChange={(event) => setTime(event.target.value)}
          className="w-[6.5rem] shrink-0 tabular-nums"
        >
          <option value="">Hora</option>
          {timeOptions(initial.slice(11, 16)).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
        {optional && (day || time) && (
          <button
            type="button"
            onClick={() => {
              setDay("");
              setTime("");
            }}
            aria-label={`Quitar ${label.toLowerCase()}`}
            className="h-9 shrink-0 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Quitar
          </button>
        )}
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        {timeZone
          ? `En tu hora (${timeZoneLabel(iso || new Date().toISOString(), timeZone)}).`
          : `En ${FALLBACK_TIME_ZONE_LABEL}.`}
      </p>
      <input ref={hiddenRef} type="hidden" name={name} value={iso} />
    </>
  );
}
