import type { Metadata } from "next";
import { openTicket } from "@/app/soporte/actions";
import { ActionForm } from "@/components/action-form";
import { InputField, SelectField } from "@/components/form-fields";
import { FormPage } from "@/components/form-page";
import { FieldRow, FormSection } from "@/components/form-section";
import { SiteHeader } from "@/components/site-header";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requireProfile } from "@/lib/auth/session";
import { TICKET_TYPES } from "@/lib/support/options";
import { FormSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Abrir ticket" };

async function NewTicketForm() {
  await requireProfile();
  return (
    <ActionForm action={openTicket} submitLabel="Enviar ticket">
      <FormSection
        group
        id="ticket"
        title="Tu ticket"
        description="Solo lo ven los admins. Te avisamos cuando respondan."
      >
        <FieldRow>
          <SelectField name="tipo" label="Tipo" options={Object.entries(TICKET_TYPES)} />
          <InputField name="asunto" label="Asunto" minLength={3} maxLength={120} />
        </FieldRow>
        <div className="grid gap-2">
          <Label htmlFor="texto">Mensaje</Label>
          <Textarea id="texto" name="texto" rows={6} maxLength={2000} required />
        </div>
      </FormSection>
      <FormSection
        group
        id="reportado"
        title="A quién reportas"
        description="Opcional y solo para reportes. Escribe el nombre de usuario exacto o el nombre del equipo."
      >
        <FieldRow>
          <InputField
            name="jugador_reportado"
            label="Jugador (opcional)"
            required={false}
            maxLength={30}
            autoComplete="off"
          />
          <InputField
            name="equipo_reportado"
            label="Equipo (opcional)"
            required={false}
            maxLength={80}
            autoComplete="off"
          />
        </FieldRow>
      </FormSection>
    </ActionForm>
  );
}

export default function NewTicketPage() {
  return (
    <>
      <SiteHeader />
      <FormPage
        title="Abrir ticket"
        description="Cuéntanos qué te gustó, qué mejorarías o qué pasó."
        back={{ href: "/soporte", label: "Soporte" }}
      >
        <Deferred fallback={<FormSkeleton sections={2} fields={3} />}>
          <NewTicketForm />
        </Deferred>
      </FormPage>
    </>
  );
}
