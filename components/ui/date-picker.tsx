"use client";

import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import { es } from "react-day-picker/locale";
import { cn } from "@/lib/utils";

/*
  Elegir un día con un calendario propio en lugar del del navegador. El día
  viaja como "2026-12-15", igual que un <input type="date">.
*/

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-15" a una fecha a mediodía local: ninguna zona le cambia el día. */
function toDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day] = match.slice(1).map(Number);
  return new Date(year, month - 1, day, 12);
}

function toValue(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const display = new Intl.DateTimeFormat("es-MX", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "mar 15 dic 2026", sin los "de" ni los puntos que agrega es-MX. */
export function formatPickedDay(value: string) {
  const date = toDate(value);
  if (!date) return "";
  const parts = display.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPart["type"]) =>
    parts.find((p) => p.type === type)?.value.replace(/\./g, "") ?? "";
  return [part("weekday"), part("day"), part("month"), part("year")].join(" ");
}

const YEARS_AHEAD = 5;

const earlier = (a: Date, b?: Date) => (b && b < a ? b : a);
const later = (a: Date, b?: Date) => (b && b > a ? b : a);

function monthYearsAgo(years?: number) {
  if (!years) return undefined;
  const today = new Date();
  return new Date(today.getFullYear() - years, today.getMonth());
}

export function DatePicker({
  id,
  labelId,
  value,
  onChange,
  min,
  max,
  required = false,
  placeholder = "Elige un día",
  describedBy,
  openYearsAgo,
  yearsAhead = YEARS_AHEAD,
  className,
}: {
  id: string;
  /** El id de su <Label>: el botón se nombra con la etiqueta y el día elegido. */
  labelId: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  placeholder?: string;
  describedBy?: string;
  /** Sin día elegido, abre en este mismo mes de hace tantos años (p. ej. nacimiento). */
  openYearsAgo?: number;
  /** Sin `max`, hasta cuántos años adelante se puede elegir. */
  yearsAhead?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selected = toDate(value);
  const minDate = min ? toDate(min) : undefined;
  const maxDate = max ? toDate(max) : undefined;
  const thisYear = new Date().getFullYear();
  // Sin límites, del año pasado a unos años adelante; un día ya guardado fuera
  // de ese rango lo amplía, para poder verlo y moverse desde ahí.
  const startMonth = minDate ?? earlier(new Date(thisYear - 1, 0), selected);
  const endMonth = maxDate ?? later(new Date(thisYear + yearsAhead, 11), selected);
  const valueId = `${id}-valor`;

  return (
    <div className={cn("relative", className)}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            ref={buttonRef}
            type="button"
            id={id}
            aria-labelledby={`${labelId} ${valueId}`}
            aria-describedby={describedBy}
            className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background pl-3 pr-2.5 text-left text-sm shadow-sm transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:ring-1 data-[state=open]:ring-ring"
          >
            <span id={valueId} className={cn("min-w-0 truncate", !selected && "text-muted-foreground")}>
              {selected ? formatPickedDay(value) : placeholder}
            </span>
            <CalendarDays aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </Popover.Trigger>
        {/* Sin portal: dentro de un <dialog> modal, lo de fuera no se puede tocar. */}
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label="Elegir día"
          // Esc cierra solo el calendario, no el <dialog> que lo contiene.
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            buttonRef.current?.focus();
          }}
          className="z-50 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none"
        >
          <DayPicker
            mode="single"
            locale={es}
            selected={selected}
            defaultMonth={selected ?? monthYearsAgo(openYearsAgo)}
            onSelect={(date) => {
              if (!date) return;
              onChange(toValue(date));
              setOpen(false);
              buttonRef.current?.focus();
            }}
            captionLayout="dropdown"
            startMonth={startMonth}
            endMonth={endMonth}
            disabled={[
              ...(minDate ? [{ before: minDate }] : []),
              ...(maxDate ? [{ after: maxDate }] : []),
            ]}
            labels={{
              labelMonthDropdown: () => "Mes",
              labelYearDropdown: () => "Año",
              labelNext: () => "Mes siguiente",
              labelPrevious: () => "Mes anterior",
            }}
            components={{
              Chevron: ({ orientation }) =>
                orientation === "left" ? (
                  <ChevronLeft aria-hidden className="size-4" />
                ) : (
                  <ChevronRight aria-hidden className="size-4" />
                ),
            }}
            classNames={{
              root: "relative",
              months: "relative",
              month: "grid gap-3",
              month_caption: "flex h-8 items-center pr-16",
              dropdowns: "flex items-center gap-1.5",
              dropdown_root:
                "relative rounded-md border border-input px-2 py-1 text-sm font-semibold capitalize focus-within:ring-1 focus-within:ring-ring hover:border-foreground/40",
              dropdown: "absolute inset-0 cursor-pointer opacity-0",
              caption_label: "flex items-center gap-1 [&_svg]:hidden",
              nav: "absolute right-0 top-0 z-10 flex gap-1",
              button_previous:
                "grid size-8 place-items-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-30",
              button_next:
                "grid size-8 place-items-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-30",
              month_grid: "border-collapse",
              weekdays: "",
              weekday: "size-9 pb-1 text-xs font-medium capitalize text-muted-foreground",
              week: "",
              day: "size-9 p-0 text-center text-sm",
              day_button:
                "size-9 rounded-md transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none",
              today: "font-bold text-primary",
              selected:
                "[&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-foreground [&>button:hover]:bg-primary/90",
              outside: "text-muted-foreground/50",
              disabled: "text-muted-foreground/40",
              hidden: "invisible",
            }}
          />
        </Popover.Content>
      </Popover.Root>
      {/* Para que el navegador avise si falta el día, como en un campo normal. */}
      <input
        tabIndex={-1}
        aria-hidden
        required={required}
        value={value}
        onChange={() => {}}
        onFocus={() => buttonRef.current?.focus()}
        className="pointer-events-none absolute inset-0 -z-10 opacity-0"
      />
    </div>
  );
}

/**
 * Un día para un formulario, con su etiqueta. Lo que se envía con `name` es
 * "2026-12-15", o vacío.
 */
export function DateField({
  id,
  name,
  label,
  defaultValue = "",
  min,
  max,
  required,
  describedBy,
  openYearsAgo,
  yearsAhead,
  optional = !required,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  required?: boolean;
  describedBy?: string;
  openYearsAgo?: number;
  yearsAhead?: number;
  /** Muestra «Quitar el día» cuando hay uno. */
  optional?: boolean;
}) {
  const [value, setValue] = useState(defaultValue);
  const hiddenRef = useRef<HTMLInputElement>(null);
  useResetTo(hiddenRef, () => setValue(defaultValue));
  const labelId = `${id}-etiqueta`;
  // Cuántas veces lo cambió la persona: el campo oculto no avisa solo.
  const [changes, setChanges] = useState(0);
  const choose = (next: string) => {
    setValue(next);
    setChanges((count) => count + 1);
  };
  // Con el valor ya puesto, un change como el de un campo normal (lo usan los
  // filtros que se aplican solos). Solo con un día completo, no a medio elegir.
  useEffect(() => {
    if (changes > 0) hiddenRef.current?.dispatchEvent(new Event("change", { bubbles: true }));
  }, [changes]);

  return (
    <div className="grid content-start gap-2">
      <label id={labelId} htmlFor={id} className="text-sm font-medium leading-none">
        {label}
      </label>
      <div className="flex gap-2">
        <DatePicker
          id={id}
          labelId={labelId}
          value={value}
          onChange={choose}
          min={min}
          max={max}
          required={required}
          describedBy={describedBy}
          openYearsAgo={openYearsAgo}
          yearsAhead={yearsAhead}
          className="min-w-0 flex-1"
        />
        {optional && value && (
          <button
            type="button"
            onClick={() => choose("")}
            aria-label={`Quitar ${label.toLowerCase()}`}
            className="h-9 shrink-0 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Quitar
          </button>
        )}
      </div>
      <input ref={hiddenRef} type="hidden" name={name} value={value} data-focus-id={id} />
    </div>
  );
}

/** Al reiniciar el formulario (form.reset()), vuelve al valor inicial. */
export function useResetTo(
  inputRef: React.RefObject<HTMLInputElement | null>,
  reset: () => void,
) {
  const resetRef = useRef(reset);
  useEffect(() => {
    resetRef.current = reset;
  });
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const onReset = () => resetRef.current();
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [inputRef]);
}
