"use client";

import { X } from "lucide-react";
import { useId, useState } from "react";
import { Select } from "@/components/ui/select";

/**
 * Varias opciones sin una casilla por cada una: las elegidas como etiquetas
 * con su ✕ y una lista para agregar otra. Cada elegida va en un campo oculto
 * con el mismo name, así el formulario manda lo mismo que con casillas.
 */
export function MultiSelect({
  name,
  legend,
  options,
  selected = [],
  hint,
  icons,
}: {
  name: string;
  legend: string;
  options: [value: string, label: string][];
  selected?: string[];
  hint?: string;
  /** Un ícono por opción para las etiquetas elegidas (decorativo). */
  icons?: Record<string, React.ReactNode>;
}) {
  const id = useId();
  const [values, setValues] = useState(() =>
    options.map(([value]) => value).filter((value) => selected.includes(value)),
  );
  const labelOf = new Map(options);
  const remaining = options.filter(([value]) => !values.includes(value));

  function add(value: string) {
    if (!value) return;
    // En el orden de la lista, no en el de elección.
    setValues(
      options.map(([option]) => option).filter((option) => option === value || values.includes(option)),
    );
  }

  return (
    <fieldset className="grid gap-2" aria-describedby={hint ? `${id}-ayuda` : undefined}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {hint && (
        <p id={`${id}-ayuda`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex min-h-9 items-center gap-1 rounded-md border border-primary/50 bg-primary/10 py-1 pl-3 pr-1 text-sm"
          >
            {icons?.[value] && (
              <span aria-hidden className="text-muted-foreground">
                {icons[value]}
              </span>
            )}
            {labelOf.get(value)}
            <input type="hidden" name={name} value={value} />
            <button
              type="button"
              aria-label={`Quitar ${labelOf.get(value)}`}
              onClick={() => setValues(values.filter((item) => item !== value))}
              className="grid size-7 place-items-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </span>
        ))}
        {remaining.length > 0 && (
          <span className="min-w-44">
            <label htmlFor={`${id}-agregar`} className="sr-only">
              Agregar a {legend.toLowerCase()}
            </label>
            <Select
              id={`${id}-agregar`}
              value=""
              onChange={(event) => add(event.target.value)}
              className="h-9"
            >
              <option value="">{values.length === 0 ? "Elegir…" : "Agregar…"}</option>
              {remaining.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </span>
        )}
      </div>
    </fieldset>
  );
}
