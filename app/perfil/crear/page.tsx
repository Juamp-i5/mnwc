import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createProfile } from "@/app/perfil/actions";
import { FormPage } from "@/components/form-page";
import { FormSection } from "@/components/form-section";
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
    <FormSection
      id="nombre"
      title="Tu perfil"
      description="Es como te verán los demás jugadores. Después podrás agregar tu foto, tus datos y tus redes."
    >
      <UsernameForm action={createProfile} submitLabel="Crear perfil" next={next} />
    </FormSection>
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
      <FormPage title="Crea tu perfil" description="Elige cómo te verán los demás jugadores.">
        <Suspense fallback={<p className="py-8">Cargando…</p>}>
          <CreateForm searchParams={searchParams} />
        </Suspense>
      </FormPage>
    </>
  );
}
