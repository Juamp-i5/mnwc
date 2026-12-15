"use client";

import { useEffect, useRef, useState } from "react";
import { InputField } from "@/components/form-fields";
import { FormatPreview } from "@/components/tournament-format/format-preview";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  FORMATS,
  MAX_GROUP_SIZE,
  MIN_GROUP_SIZE,
  type Format,
} from "@/lib/tournaments/options";
import { tournamentPreview, type Preview } from "@/lib/tournaments/preview";

const ONE_PHASE: Format[] = ["eliminacion_directa", "doble_eliminacion", "suizo", "round_robin"];
const TWO_PHASES: Format[] = ["grupos", "play_ins"];

/** Las fases de cada formato y qué pasa en él, en una línea. */
const PHASES: Record<Format, { phases: string[]; text: string }> = {
  eliminacion_directa: {
    phases: ["Eliminación directa"],
    text: "Quien pierde queda fuera; la final decide al campeón.",
  },
  doble_eliminacion: {
    phases: ["Doble eliminación"],
    text: "Hay que perder dos veces para quedar fuera: quien pierde baja a la llave de perdedores.",
  },
  suizo: {
    phases: ["Suizo"],
    text: "Cada ronda cruza equipos con el mismo récord; gana el primero de la tabla.",
  },
  round_robin: {
    phases: ["Round robin"],
    text: "Todos contra todos; gana el primero de la tabla.",
  },
  grupos: {
    phases: ["Grupos", "Eliminación directa"],
    text: "Todos contra todos dentro de cada grupo; los mejores de cada grupo pasan a la llave.",
  },
  play_ins: {
    phases: ["Play-ins", "Eliminación directa"],
    text: "Las semillas más bajas juegan por los lugares que faltan; luego, la llave completa.",
  },
};

function PhaseStrip({ format }: { format: Format }) {
  const { phases, text } = PHASES[format];
  return (
    <div className="grid gap-2">
      <ol className="flex flex-wrap items-center gap-2 text-sm">
        {phases.map((phase, index) => (
          <li key={phase} className="flex items-center gap-2">
            {index > 0 && (
              <span aria-hidden className="text-muted-foreground">
                →
              </span>
            )}
            <span className="rounded-lg border bg-background px-3 py-1.5">
              <span className="text-xs text-muted-foreground">
                {phases.length > 1 ? `Fase ${index + 1}` : "Una fase"}
                <span className="sr-only">:</span>
              </span>{" "}
              <span className="font-semibold">{phase}</span>
            </span>
          </li>
        ))}
      </ol>
      <p id="formato_ayuda" className="text-sm text-muted-foreground">
        {text}
      </p>
    </div>
  );
}

/** Lee un número del formulario; NaN si está vacío o no es número. */
function readNumber(form: HTMLFormElement | null | undefined, name: string) {
  const field = form?.elements.namedItem(name);
  return field instanceof HTMLInputElement && field.value !== "" ? Number(field.value) : NaN;
}

/**
 * El formato del torneo en fases, sus campos de grupos y la vista previa con
 * equipos de ejemplo. La vista previa usa el cupo que se escribe arriba.
 */
export function FormatField({
  defaultFormat = "eliminacion_directa",
  defaultCapacity,
  defaultGroupSize,
  defaultQualifiers,
}: {
  defaultFormat?: Format;
  defaultCapacity: number;
  defaultGroupSize: number;
  defaultQualifiers: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [format, setFormat] = useState<Format>(defaultFormat);
  const [teams, setTeams] = useState(defaultCapacity);
  const [groupSize, setGroupSize] = useState(defaultGroupSize);
  const [qualifiers, setQualifiers] = useState(defaultQualifiers);

  // El cupo vive en otra sección del formulario: se sigue desde aquí.
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const read = () => {
      setTeams(readNumber(form, "cupo_equipos"));
      setGroupSize(readNumber(form, "equipos_por_grupo"));
      setQualifiers(readNumber(form, "clasifican_por_grupo"));
      const select = form.elements.namedItem("formato");
      if (select instanceof HTMLSelectElement) setFormat(select.value as Format);
    };
    read();
    // Al reiniciar, los campos vuelven a su valor después del evento.
    const afterReset = () => setTimeout(read);
    form.addEventListener("input", read);
    form.addEventListener("reset", afterReset);
    return () => {
      form.removeEventListener("input", read);
      form.removeEventListener("reset", afterReset);
    };
  }, []);

  const isGroups = format === "grupos";
  // Si la vista previa falla en un caso que no se previó, el formulario sigue.
  let preview: Preview;
  try {
    preview = tournamentPreview(format, teams, { groupSize, qualifiers });
  } catch {
    preview = { error: "No se pudo armar la vista previa con estos números." };
  }

  return (
    <div ref={ref} className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="formato">Formato</Label>
        <Select
          id="formato"
          name="formato"
          defaultValue={defaultFormat}
          aria-describedby="formato_ayuda"
          onChange={(event) => setFormat(event.target.value as Format)}
        >
          <optgroup label="Una fase">
            {ONE_PHASE.map((value) => (
              <option key={value} value={value}>
                {FORMATS[value]}
              </option>
            ))}
          </optgroup>
          <optgroup label="Dos fases">
            {TWO_PHASES.map((value) => (
              <option key={value} value={value}>
                {FORMATS[value]} → eliminación directa
              </option>
            ))}
          </optgroup>
        </Select>
      </div>
      <PhaseStrip format={format} />

      {/* Desactivados no se envían ni se validan: solo cuentan con grupos. */}
      <fieldset
        disabled={!isGroups}
        hidden={!isGroups}
        className={isGroups ? "grid gap-4 sm:grid-cols-2" : undefined}
      >
        <legend className="sr-only">Grupos</legend>
        <InputField
          name="equipos_por_grupo"
          label="Equipos por grupo"
          type="number"
          min={MIN_GROUP_SIZE}
          max={MAX_GROUP_SIZE}
          defaultValue={defaultGroupSize}
        />
        <InputField
          name="clasifican_por_grupo"
          label="Pasan por grupo"
          type="number"
          min={1}
          max={MAX_GROUP_SIZE - 1}
          defaultValue={defaultQualifiers}
        />
      </fieldset>

      <figure className="grid gap-4 rounded-xl border border-dashed bg-muted/30 p-4 sm:p-5">
        <figcaption className="grid gap-0.5">
          <span className="text-sm font-semibold">Vista previa</span>
          <span className="text-xs text-muted-foreground">
            {Number.isInteger(teams) ? `Con el cupo de ${teams} equipos` : "Con el cupo"}{" "}
            y equipos de ejemplo, en orden de semilla. Si se inscriben menos,
            la llave se ajusta al iniciar.
          </span>
        </figcaption>
        <FormatPreview preview={preview} />
      </figure>
    </div>
  );
}
