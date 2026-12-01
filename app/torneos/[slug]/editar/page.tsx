import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { updateTournament } from "@/app/torneos/actions";
import { ActionForm } from "@/components/action-form";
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
        <p className="text-muted-foreground">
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
      <main className="mx-auto grid w-full max-w-3xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Editar torneo</h1>
        <Suspense fallback={<p>Cargando…</p>}>
          <EditForm params={params} />
        </Suspense>
      </main>
    </>
  );
}
