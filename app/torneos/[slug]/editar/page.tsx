import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { updateTournament } from "@/app/torneos/actions";
import { ActionForm } from "@/components/action-form";
import { FormPage } from "@/components/form-page";
import { SiteHeader } from "@/components/site-header";
import { TournamentFields } from "@/components/tournament-fields";
import { requireAdmin } from "@/lib/auth/session";
import { getTournament } from "@/lib/tournaments/queries";
import { isEditable } from "@/lib/tournaments/status";

export const metadata: Metadata = { title: "Editar torneo" };

type Params = Promise<{ slug: string }>;

async function EditForm({ params }: { params: Params }) {
  await requireAdmin();
  const tournament = await getTournament((await params).slug);
  if (!tournament || !isEditable(tournament.state)) notFound();

  return (
    <>
      {tournament.registered > 0 && (
        <p className="pt-6 text-muted-foreground">
          Ya hay equipos inscritos: no puedes cambiar la cuota, la bolsa, el
          formato ni los rangos, y el cupo no puede ser menor que{" "}
          {tournament.registered}.
        </p>
      )}
      <ActionForm action={updateTournament} submitLabel="Guardar cambios">
        <input type="hidden" name="torneo_id" value={tournament.id} />
        <TournamentFields tournament={tournament} />
      </ActionForm>
    </>
  );
}

export default function EditTournamentPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <FormPage
        title="Editar torneo"
      >
        <Suspense fallback={<p className="py-8">Cargando…</p>}>
          <EditForm params={params} />
        </Suspense>
      </FormPage>
    </>
  );
}
