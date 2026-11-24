import type { Metadata } from "next";
import { Suspense } from "react";
import { updateUsername } from "@/app/perfil/actions";
import { CenteredCard } from "@/components/centered-card";
import { SiteHeader } from "@/components/site-header";
import { UsernameForm } from "@/components/username-form";
import { requireProfile } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Mi perfil" };

async function ProfileForm() {
  const { username } = await requireProfile();
  return (
    <UsernameForm
      action={updateUsername}
      submitLabel="Guardar cambios"
      username={username}
    />
  );
}

export default function ProfilePage() {
  return (
    <>
      <SiteHeader />
      <CenteredCard title="Mi perfil">
        <Suspense fallback={<p>Cargando…</p>}>
          <ProfileForm />
        </Suspense>
      </CenteredCard>
    </>
  );
}
