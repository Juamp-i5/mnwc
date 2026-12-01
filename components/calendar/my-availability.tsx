import { deleteAvailability, markAvailability } from "@/app/calendario/actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InputField, SelectField } from "@/components/form-fields";
import { DateTimeField, LocalTimeRange } from "@/components/local-time";
import { AVAILABILITY_STATES, BLOCK_DURATIONS } from "@/lib/calendar/options";
import { type AvailabilityBlock } from "@/lib/calendar/queries";

/** Marcar y borrar los bloques propios de la semana. */
export function MyAvailability({ blocks }: { blocks: AvailabilityBlock[] }) {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <section aria-labelledby="marcar-disponibilidad" className="grid gap-3">
        <h2 id="marcar-disponibilidad" className="text-xl font-semibold">
          Marcar disponibilidad
        </h2>
        <p className="text-sm text-muted-foreground">
          Tus compañeros de equipo la ven en el calendario del equipo para encontrar una hora
          en que todos puedan. Nadie más la ve.
        </p>
        <ActionForm action={markAvailability} submitLabel="Guardar disponibilidad">
          <div className="grid gap-4 sm:grid-cols-2">
            <DateTimeField name="inicio_en" id="disponible-desde" label="Desde" />
            <SelectField
              name="duracion"
              id="disponible-duracion"
              label="Durante"
              options={Object.entries(BLOCK_DURATIONS)}
              defaultValue={180}
            />
          </div>
          <SelectField
            name="estado"
            id="disponible-estado"
            label="Estado"
            options={Object.entries(AVAILABILITY_STATES)}
          />
          <InputField
            name="nota"
            label="Nota (opcional)"
            maxLength={200}
            required={false}
          />
        </ActionForm>
      </section>
      <section aria-labelledby="mis-bloques" className="grid gap-3">
        <h2 id="mis-bloques" className="text-xl font-semibold">
          Tu disponibilidad de esta semana
        </h2>
        {blocks.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no marcas nada esta semana.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {blocks.map((block) => (
              <li key={block.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <span className="grid text-sm">
                  <span className="font-semibold">{AVAILABILITY_STATES[block.state]}</span>
                  <span className="text-muted-foreground">
                    <LocalTimeRange start={block.startsAt} end={block.endsAt} />
                  </span>
                  {block.note && <span className="text-muted-foreground">{block.note}</span>}
                </span>
                <ConfirmDialog
                  action={deleteAvailability}
                  fields={{ bloque_id: block.id }}
                  label="Borrar"
                  ariaLabel={`Borrar el bloque ${AVAILABILITY_STATES[block.state].toLowerCase()}`}
                  title="¿Borrar el bloque?"
                  description="Se quita de tu disponibilidad."
                  confirmLabel="Borrar"
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
