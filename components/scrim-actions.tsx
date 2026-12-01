import {
  acceptScrim,
  cancelScrim,
  respondScrim,
} from "@/app/scrims/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, type Option } from "@/components/form-fields";
import { DateTimeField } from "@/components/local-time";
import { ReasonField } from "@/components/reason-field";
import { type Scrim } from "@/lib/scrims/queries";
import { SCRIM_FORMATS, type scrimView } from "@/lib/scrims/status";

type View = ReturnType<typeof scrimView>;

/** Botones según quién mira. La base vuelve a comprobar cada acción. */
export function ScrimActions({
  scrim,
  view,
  teamNames,
  isAdmin,
}: {
  scrim: Scrim;
  view: View;
  teamNames: Map<number, string>;
  isAdmin: boolean;
}) {
  const fields = { scrim_id: scrim.id };
  const isActive = ["disponible", "tomada", "confirmada"].includes(scrim.state);
  const canModerate = isAdmin && view.role === null && isActive;

  if (
    view.acceptTeamIds.length === 0 &&
    !view.canRespond &&
    !view.canCancel &&
    !canModerate
  ) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {view.acceptTeamIds.map((teamId) => {
        const team = teamNames.get(teamId);
        return (
          <ConfirmDialog
            key={teamId}
            action={acceptScrim}
            fields={{ ...fields, equipo_id: teamId }}
            label={
              view.acceptTeamIds.length === 1 ? "Aceptar" : `Aceptar con ${team}`
            }
            ariaLabel={`Aceptar la scrim con ${team}`}
            title={`¿Aceptar con ${team}?`}
            description={`Se avisará al propietario de ${scrim.host.nombre}. La scrim queda apartada para ${team} hasta que la confirme o la rechace.`}
            confirmLabel="Aceptar scrim"
            variant="default"
          >
            {scrim.offeredServers.length > 1 && (
              <SelectField
                name="servidor"
                id={`servidor-${teamId}`}
                label="¿En qué servidor la juegan?"
                options={scrim.offeredServers.map((code): Option => [code, code])}
              />
            )}
            <details className="grid gap-3">
              <summary className="cursor-pointer text-sm underline underline-offset-4">
                Proponer otro horario o formato (opcional)
              </summary>
              <div className="grid gap-3 pt-3">
                <p className="text-sm text-muted-foreground">
                  El anfitrión acepta la propuesta al confirmar, o la rechaza y la
                  scrim vuelve a estar disponible. Deja vacío lo que no cambies.
                </p>
                <DateTimeField
                  name="inicio_en"
                  id={`inicio_en-${teamId}`}
                  label="Empieza"
                  optional
                />
                <DateTimeField
                  name="fin_en"
                  id={`fin_en-${teamId}`}
                  label="Termina"
                  optional
                />
                <SelectField
                  name="formato"
                  id={`formato-${teamId}`}
                  label="Formato"
                  options={[
                    ["", "El mismo"],
                    ...Object.entries(SCRIM_FORMATS),
                  ]}
                  defaultValue=""
                />
              </div>
            </details>
          </ConfirmDialog>
        );
      })}
      {view.canRespond && (
        <>
          <ConfirmDialog
            action={respondScrim}
            fields={{ ...fields, aceptar: "true" }}
            label="Confirmar"
            title={
              scrim.proposal
                ? `¿Confirmar contra ${scrim.rival?.nombre} con su contrapropuesta?`
                : `¿Confirmar contra ${scrim.rival?.nombre}?`
            }
            description="Se avisará a su propietario y cada uno verá el Discord del otro."
            confirmLabel="Confirmar scrim"
            variant="default"
          />
          <ConfirmDialog
            action={respondScrim}
            fields={{ ...fields, aceptar: "false" }}
            label="Rechazar"
            title={`¿Rechazar a ${scrim.rival?.nombre}?`}
            description="Se le avisará y la scrim volverá a estar disponible para otros equipos."
            confirmLabel="Rechazar"
          />
        </>
      )}
      {view.canCancel && (
        <ConfirmDialog
          action={cancelScrim}
          fields={fields}
          label="Cancelar scrim"
          title="¿Cancelar la scrim?"
          description="Se avisará al propietario del otro equipo, si lo hay. No se puede deshacer."
          confirmLabel="Cancelar scrim"
        />
      )}
      {canModerate && (
        <ConfirmDialog
          action={cancelScrim}
          fields={fields}
          label="Cancelar como admin"
          title="¿Cancelar la scrim?"
          description="Se avisará a los capitanes. El motivo queda en la auditoría."
          confirmLabel="Cancelar scrim"
        >
          <ReasonField id={`motivo-scrim-${scrim.id}`} />
        </ConfirmDialog>
      )}
    </div>
  );
}
