"use client";

import { useId, useRef } from "react";
import { editTeamEvent } from "@/app/calendario/actions";
import { ActionForm } from "@/components/action-form";
import { DateTimeField } from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EVENT_DURATIONS } from "@/lib/calendar/options";

const MINUTE_MS = 60_000;

type Event = {
  id: number;
  title: string;
  note: string | null;
  startsAt: string;
  endsAt: string;
};

/** Cambiar título, inicio, duración o nota de un evento del equipo. */
export function EditEventDialog({ event }: { event: Event }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const minutes =
    (Date.parse(event.endsAt) - Date.parse(event.startsAt)) / MINUTE_MS;
  const listed = Object.hasOwn(EVENT_DURATIONS, minutes);

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Editar ${event.title}`}
        onClick={() => dialogRef.current?.showModal()}
      >
        Editar
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border bg-background p-6 text-foreground backdrop:bg-black/60"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={`${id}-title`} className="text-lg font-semibold">
            Editar evento
          </h2>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => dialogRef.current?.close()}
          >
            Volver
          </Button>
        </div>
        <ActionForm
          action={editTeamEvent}
          submitLabel="Guardar cambios"
          onSuccess={() => dialogRef.current?.close()}
        >
          <input type="hidden" name="evento_id" value={event.id} />
          <div className="grid gap-2">
            <Label htmlFor={`${id}-titulo`}>Título</Label>
            <Input
              id={`${id}-titulo`}
              name="titulo"
              required
              maxLength={80}
              defaultValue={event.title}
            />
          </div>
          {/* Una debajo de otra: en el diálogo no caben día, hora y duración en una fila. */}
          <div className="grid gap-4">
            <DateTimeField
              name="inicio_en"
              id={`${id}-inicio`}
              label="Inicio"
              defaultIso={event.startsAt}
            />
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-duracion`}>Duración</Label>
              {/* Con la duración guardada se vuelve a crear: reset() regresa a la
                  opción del primer render, no a la de defaultValue. */}
              <Select
                key={minutes}
                id={`${id}-duracion`}
                name="duracion"
                required
                defaultValue={listed ? minutes : ""}
              >
                {/* Si no está en la lista, que la elija en vez de recortarla. */}
                {!listed && <option value="">Elige una duración</option>}
                {Object.entries(EVENT_DURATIONS).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-nota`}>Nota (opcional)</Label>
            <Textarea
              id={`${id}-nota`}
              name="nota"
              maxLength={500}
              rows={2}
              defaultValue={event.note ?? ""}
            />
          </div>
        </ActionForm>
      </dialog>
    </>
  );
}
