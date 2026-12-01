import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { publishScrim } from "@/app/scrims/actions";
import { ActionForm } from "@/components/action-form";
import {
  InputField,
  SelectField,
  type Option,
} from "@/components/form-fields";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth/session";
import { SCRIM_FORMATS } from "@/lib/scrims/status";
import { getMyTeams } from "@/lib/teams/queries";
import { TIME_ZONE_LABEL } from "@/lib/tournaments/dates";
import { getRanks } from "@/lib/tournaments/queries";

export const metadata: Metadata = { title: "Publicar scrim" };

/** Los nombres de los campos son los de publishSchema. */
async function PublishForm() {
  const { userId } = await requireProfile();
  const [teams, ranks] = await Promise.all([getMyTeams(userId), getRanks()]);
  const captained = teams.filter(({ canManage }) => canManage);
  if (captained.length === 0) {
    return (
      <div className="grid justify-items-start gap-3">
        <p>Solo el propietario o un manager de un equipo pueden publicar una scrim.</p>
        <Button asChild>
          <Link href="/equipos/crear">Crear equipo</Link>
        </Button>
      </div>
    );
  }

  const rankOptions: Option[] = [
    ["", "Cualquiera"],
    ...ranks.map(({ id, name }): Option => [id, name]),
  ];

  return (
    <ActionForm action={publishScrim} submitLabel="Publicar scrim">
      <SelectField
        name="equipo_id"
        label="Equipo"
        options={captained.map(({ team }): Option => [team.id, team.nombre])}
      />
      <InputField
        name="inicio_en"
        label={`Fecha y hora de inicio (${TIME_ZONE_LABEL})`}
        type="datetime-local"
      />
      <SelectField
        name="formato"
        label="Formato"
        options={Object.entries(SCRIM_FORMATS)}
        defaultValue="BO3"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="rango_min_id"
          label="Rango buscado: desde"
          options={rankOptions}
          defaultValue=""
        />
        <SelectField
          name="rango_max_id"
          label="Rango buscado: hasta"
          options={rankOptions}
          defaultValue=""
        />
      </div>
      <p className="text-sm text-muted-foreground">
        El rango solo orienta a los demás equipos; no impide que te acepten.
        Si nadie la confirma antes de la hora de inicio, se cancela sola.
      </p>
    </ActionForm>
  );
}

export default function PublishScrimPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-2xl gap-8 px-5 py-12">
        <h1 className="text-3xl font-bold">Publicar scrim</h1>
        <Suspense fallback={<p>Cargando…</p>}>
          <PublishForm />
        </Suspense>
      </main>
    </>
  );
}
