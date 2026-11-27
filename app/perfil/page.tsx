import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { deleteAccount, updateUsername } from "@/app/perfil/actions";
import { CenteredCard } from "@/components/centered-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SiteHeader } from "@/components/site-header";
import { UsernameForm } from "@/components/username-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      <section aria-labelledby="eliminar" className="grid gap-2 border-t pt-4">
        <h2 id="eliminar" className="font-semibold">
          Eliminar cuenta
        </h2>
        <p className="text-sm text-muted-foreground">
          Tu nombre de usuario se borra y queda libre; los torneos y partidos en
          los que jugaste se conservan sin tu nombre. Antes transfiere la
          capitanía o disuelve tus equipos. No se puede deshacer.
        </p>
        <div>
          <ConfirmDialog
            action={deleteAccount}
            fields={{}}
            label="Eliminar cuenta"
            title="¿Eliminar tu cuenta?"
            description={`Se cerrará tu sesión y ${username} dejará de existir. No se puede deshacer.`}
            confirmLabel="Eliminar mi cuenta"
          >
            <div className="grid gap-2">
              <Label htmlFor="confirmacion">
                Para confirmar, escribe tu usuario: {username}
              </Label>
              <Input
                id="confirmacion"
                name="confirmacion"
                autoComplete="off"
                required
              />
            </div>
          </ConfirmDialog>
        </div>
      </section>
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
