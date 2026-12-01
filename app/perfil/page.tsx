import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  deleteAccount,
  updateSocialLinks,
  updateUsername,
} from "@/app/perfil/actions";
import { ActionForm } from "@/components/action-form";
import { CenteredCard } from "@/components/centered-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SiteHeader } from "@/components/site-header";
import { SocialLinkFields } from "@/components/social-links";
import { UsernameForm } from "@/components/username-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireProfile } from "@/lib/auth/session";
import { getSocialLinks } from "@/lib/profile/queries";
import { isRiotEnabled } from "@/lib/riot/server";

export const metadata: Metadata = { title: "Mi perfil" };

async function ProfileForm() {
  const { userId, username } = await requireProfile();
  const links = await getSocialLinks(userId);
  return (
    <div className="grid gap-4">
      <UsernameForm
        action={updateUsername}
        submitLabel="Guardar cambios"
        username={username}
      />
      <Button asChild variant="outline">
        <Link href={`/jugadores/${username}`}>Ver mi perfil público</Link>
      </Button>
      {isRiotEnabled() && (
        <Button asChild variant="outline">
          <Link href="/perfil/riot">Cuenta de Riot</Link>
        </Button>
      )}
      <section aria-labelledby="redes" className="grid gap-3 border-t pt-4">
        <h2 id="redes" className="font-semibold">
          Redes
        </h2>
        <p className="text-sm text-muted-foreground">
          Se muestran en tu perfil público.
        </p>
        <ActionForm action={updateSocialLinks} submitLabel="Guardar redes">
          <SocialLinkFields values={links} />
        </ActionForm>
      </section>
      <section aria-labelledby="eliminar" className="grid gap-2 border-t pt-4">
        <h2 id="eliminar" className="font-semibold">
          Eliminar cuenta
        </h2>
        <p className="text-sm text-muted-foreground">
          Tu nombre de usuario se borra y queda libre; los torneos y partidos en
          los que jugaste se conservan sin tu nombre. Antes transfiere la
          propiedad o disuelve tus equipos. No se puede deshacer.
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
