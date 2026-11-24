import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { updateUsername } from "@/app/perfil/actions";
import { CenteredCard } from "@/components/centered-card";
import { SiteHeader } from "@/components/site-header";
import { UsernameForm } from "@/components/username-form";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth/session";
import { isRiotEnabled } from "@/lib/riot/server";

export const metadata: Metadata = { title: "Mi perfil" };

async function ProfileForm() {
  const { username } = await requireProfile();
  return (
    <div className="grid gap-4">
      <UsernameForm
        action={updateUsername}
        submitLabel="Guardar cambios"
        username={username}
      />
      {isRiotEnabled() && (
        <Button asChild variant="outline">
          <Link href="/perfil/riot">Cuenta de Riot</Link>
        </Button>
      )}
    </div>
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
