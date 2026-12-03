import { publishListing, withdrawListing } from "@/app/fichajes/actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, type Option } from "@/components/form-fields";
import { FormSection } from "@/components/form-section";
import { CheckboxGroup } from "@/components/transfers/checkbox-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type Server } from "@/lib/servers";
import { AVAILABILITY, TRANSFER_ROLES } from "@/lib/transfers/options";
import { type getMyListing } from "@/lib/transfers/queries";

type Listing = Awaited<ReturnType<typeof getMyListing>>;

const PRIORITIES = ["Rol principal", "Segundo rol (opcional)", "Tercer rol (opcional)"];

/** La ficha del jugador en fichajes: publicarla, cambiarla o retirarla. */
export function ListingForm({ listing, servers }: { listing: Listing; servers: Server[] }) {
  const roleOptions: Option[] = Object.entries(TRANSFER_ROLES);
  return (
    <FormSection
      id="busco-equipo"
      title="Busco equipo"
      description={
        listing
          ? "Tu ficha está en Fichajes. Los equipos ven tu rango, tus cuentas, tus idiomas y tus redes."
          : "Publica tu ficha en Fichajes para que los equipos te inviten. Se muestran tu rango, tus cuentas, tus idiomas y tus redes."
      }
    >
      <ActionForm action={publishListing} submitLabel={listing ? "Guardar ficha" : "Publicar ficha"}>
        <div className="grid gap-4 sm:grid-cols-3">
          {PRIORITIES.map((label, index) => (
            <SelectField
              key={label}
              name="roles"
              id={`ficha_rol_${index}`}
              label={label}
              options={index === 0 ? roleOptions : [["", "Ninguno"], ...roleOptions]}
              defaultValue={listing?.roles[index] ?? ""}
            />
          ))}
        </div>
        <CheckboxGroup
          name="servidores"
          legend="Servidores donde juegas"
          options={servers.map(({ code }) => [code, code])}
          checked={listing?.servers}
        />
        <CheckboxGroup
          name="disponibilidad"
          legend="Disponibilidad"
          options={Object.entries(AVAILABILITY)}
          checked={listing?.availability}
        />
        <div className="grid gap-2">
          <Label htmlFor="ficha_nota">Nota (opcional)</Label>
          <Textarea
            id="ficha_nota"
            name="nota"
            rows={3}
            maxLength={500}
            defaultValue={listing?.note ?? ""}
          />
        </div>
      </ActionForm>
      {listing && (
        <div>
          <ConfirmDialog
            action={withdrawListing}
            fields={{}}
            label="Retirar ficha"
            title="¿Retirar tu ficha?"
            description="Dejas de aparecer en Fichajes. Puedes volver a publicarla."
            confirmLabel="Retirar"
          />
        </div>
      )}
    </FormSection>
  );
}
