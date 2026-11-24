import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createProfile } from "@/app/perfil/actions";
import { CenteredCard } from "@/components/centered-card";
import { SiteHeader } from "@/components/site-header";
import { UsernameForm } from "@/components/username-form";
import { requireUser } from "@/lib/auth/session";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Crea tu perfil" };

async function CreateForm({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireUser();
  if (profile) redirect("/perfil");
  const next = firstParam((await searchParams).next);

  return (
    <UsernameForm
      action={createProfile}
      submitLabel="Crear perfil"
      next={next}
    />
  );
}

export default function CreateProfilePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <CenteredCard
        title="Crea tu perfil"
        description="Elige cómo te verán los demás jugadores."
      >
        <Suspense fallback={<p>Cargando…</p>}>
          <CreateForm searchParams={searchParams} />
        </Suspense>
      </CenteredCard>
    </>
  );
}
