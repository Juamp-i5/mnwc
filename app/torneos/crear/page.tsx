import type { Metadata } from "next";
import { Suspense } from "react";
import { createTournament } from "@/app/torneos/actions";
import { ActionForm } from "@/components/action-form";
import { SiteHeader } from "@/components/site-header";
import { TournamentFields } from "@/components/tournament-fields";
import { requireAdmin } from "@/lib/auth/session";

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
      <main className="mx-auto grid max-w-2xl gap-8 px-5 py-12">
        <h1 className="text-3xl font-bold">Crear torneo</h1>
        <Suspense fallback={<p>Cargando…</p>}>
          <CreateForm />
        </Suspense>
      </main>
    </>
  );
}
