import type { Metadata } from "next";
import { createTournament } from "@/app/torneos/actions";
import { ActionForm } from "@/components/action-form";
import { FormPage } from "@/components/form-page";
import { SiteHeader } from "@/components/site-header";
import { TournamentFields } from "@/components/tournament-fields";
import { requireAdmin } from "@/lib/auth/session";
import { FormSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Crear torneo" };

async function CreateForm() {
  await requireAdmin();
  return (
    <ActionForm action={createTournament} submitLabel="Guardar borrador">
      <TournamentFields />
    </ActionForm>
  );
}

export default function CreateTournamentPage() {
  return (
    <>
      <SiteHeader />
      <FormPage
        title="Crear torneo"
        description="Se guarda como borrador; lo publicas cuando esté listo."
        back={{ href: "/torneos", label: "Torneos" }}
      >
        <Deferred fallback={<FormSkeleton sections={2} fields={4} />}>
          <CreateForm />
        </Deferred>
      </FormPage>
    </>
  );
}
