import type { Metadata } from "next";
import { createTeam } from "@/app/equipos/actions";
import { ActionForm } from "@/components/action-form";
import { FormPage } from "@/components/form-page";
import { FormSection } from "@/components/form-section";
import { MembershipFields } from "@/components/membership-fields";
import { SiteHeader } from "@/components/site-header";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireProfile } from "@/lib/auth/session";
import { FormSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Crear equipo" };

async function CreateForm() {
  await requireProfile();
  return (
    <ActionForm action={createTeam} submitLabel="Crear equipo">
      <FormSection
        group
        id="equipo-nuevo"
        title="Tu equipo"
        description="Serás su propietario y su capitán. Después podrás invitar jugadores, subir el logo y elegir sus servidores."
      >
        <div className="grid gap-2">
          <Label htmlFor="nombre">Nombre del equipo</Label>
          <Input
            id="nombre"
            name="nombre"
            autoComplete="off"
            required
            minLength={3}
            maxLength={40}
          />
        </div>
        <fieldset className="grid gap-3">
          <legend className="mb-3 text-sm text-muted-foreground">Tu lugar en el equipo.</legend>
          <MembershipFields />
        </fieldset>
      </FormSection>
    </ActionForm>
  );
}

export default function CreateTeamPage() {
  return (
    <>
      <SiteHeader />
      <FormPage title="Crear equipo" back={{ href: "/equipos", label: "Mis equipos" }}>
        <Deferred fallback={<FormSkeleton sections={1} fields={3} />}>
          <CreateForm />
        </Deferred>
      </FormPage>
    </>
  );
}
