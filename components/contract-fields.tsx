import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** El contrato que el equipo propone al invitar: opcional, por fecha o por torneos. */
export function ContractFields({ idPrefix = "contrato" }: { idPrefix?: string }) {
  const dateId = `${idPrefix}-hasta`;
  const tournamentsId = `${idPrefix}-torneos`;
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-sm font-medium">Contrato (opcional)</legend>
      <p id={`${idPrefix}-ayuda`} className="text-xs text-muted-foreground">
        Hasta una fecha o por un número de torneos, no los dos. Es público y solo
        informativo: el jugador puede salir cuando quiera, pero si sale antes queda
        registrado en su perfil.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <Label htmlFor={dateId}>Hasta el día</Label>
          <Input
            id={dateId}
            name="contrato_hasta"
            type="date"
            aria-describedby={`${idPrefix}-ayuda`}
          />
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor={tournamentsId}>O por torneos</Label>
          <Input
            id={tournamentsId}
            name="contrato_torneos"
            type="number"
            min={1}
            max={20}
            inputMode="numeric"
            aria-describedby={`${idPrefix}-ayuda`}
          />
        </div>
      </div>
    </fieldset>
  );
}
