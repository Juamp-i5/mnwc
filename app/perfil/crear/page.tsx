import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createProfile } from "@/app/perfil/actions";
import { FormPage } from "@/components/form-page";
import { FormSection } from "@/components/form-section";
import { SiteHeader } from "@/components/site-header";
import { UsernameForm } from "@/components/username-form";
import { requireUser } from "@/lib/auth/session";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { FormSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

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
      <UsernameForm action={createProfile} submitLabel="Crear perfil" next={next} confirmAge />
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
        <Deferred fallback={<FormSkeleton sections={1} fields={4} />}>
          <CreateForm searchParams={searchParams} />
        </Deferred>
      </FormPage>
    </>
  );
}
