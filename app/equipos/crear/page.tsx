import type { Metadata } from "next";
import { Suspense } from "react";
import { createTeam } from "@/app/equipos/actions";
import { ActionForm } from "@/components/action-form";
import { CenteredCard } from "@/components/centered-card";
import { MembershipFields } from "@/components/membership-fields";
import { SiteHeader } from "@/components/site-header";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireProfile } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Crear equipo" };

async function CreateForm() {
  await requireProfile();
  return (
    <ActionForm action={createTeam} submitLabel="Crear equipo">
      <div className="grid gap-2">
        <Label htmlFor="nombre">Nombre del equipo</Label>
        <Input
          id="nombre"
          name="nombre"
          autoComplete="off"
          required
          minLength={3}
          maxLength={40}
        />
      </div>
      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm text-muted-foreground">
          Tu lugar en el equipo. Serás su propietario y su capitán.
        </legend>
        <MembershipFields />
      </fieldset>
    </ActionForm>
  );
}

export default function CreateTeamPage() {
  return (
    <>
      <SiteHeader />
      <CenteredCard title="Crear equipo">
        <Suspense fallback={<p>Cargando…</p>}>
          <CreateForm />
        </Suspense>
      </CenteredCard>
    </>
  );
}
