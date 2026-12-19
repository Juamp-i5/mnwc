import type { Metadata } from "next";
import Link from "next/link";
import { publishScrim } from "@/app/scrims/actions";
import { ActionForm } from "@/components/action-form";
import { SelectField, type Option } from "@/components/form-fields";
import { FormPage } from "@/components/form-page";
import { FieldRow, FormSection } from "@/components/form-section";
import { DateTimeField } from "@/components/local-time";
import { SiteHeader } from "@/components/site-header";
import { MultiSelect } from "@/components/multi-select";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth/session";
import { SCRIM_FORMATS } from "@/lib/scrims/status";
import { getMyTeams } from "@/lib/teams/queries";
import { getRanks } from "@/lib/tournaments/queries";
import { FormSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";
import { RankSelect } from "@/components/rank-select";

export const metadata: Metadata = { title: "Publicar scrim" };

/** Los nombres de los campos son los de publishSchema. */
async function PublishForm() {
  const { userId } = await requireProfile();
  const [teams, ranks] = await Promise.all([getMyTeams(userId), getRanks()]);
  const captained = teams.filter(({ canManage }) => canManage);
  if (captained.length === 0) {
    return (
      <div className="grid justify-items-start gap-3 py-8">
        <p>Solo el propietario o un manager de un equipo pueden publicar una scrim.</p>
        <Button asChild>
          <Link href="/equipos/crear">Crear equipo</Link>
        </Button>
      </div>
    );
  }

  // Los servidores de sus equipos; la base revisa que el elegido sea del equipo.
  const servers = [...new Set(captained.flatMap(({ team }) => team.servers))].toSorted();

  return (
    <ActionForm action={publishScrim} submitLabel="Publicar scrim">
      <FormSection
        group
        id="scrim-equipo"
        title="Equipo y horario"
        description="Si nadie la confirma antes de la hora de inicio, se cancela sola."
      >
        <SelectField
          name="equipo_id"
          label="Equipo"
          options={captained.map(({ team }): Option => [team.id, team.nombre])}
        />
        {servers.length > 1 && (
          <MultiSelect
            name="servidores"
            legend="Servidores"
            hint="Dónde buscas scrim, de los servidores de tu equipo. Sin marcar ninguno, en todos. Quien la acepte elige en cuál se juega."
            options={servers.map((code) => [code, code])}
          />
        )}
        <FieldRow>
          <DateTimeField name="inicio_en" label="Fecha y hora de inicio" />
          <DateTimeField
            name="fin_en"
            label="Hasta (opcional, para una franja como de 5 a 6 pm)"
            optional
          />
        </FieldRow>
      </FormSection>
      <FormSection
        group
        id="scrim-formato"
        title="Formato y rango"
        description="El rango solo orienta a los demás equipos; no impide que te acepten."
      >
        <SelectField
          name="formato"
          label="Formato"
          options={Object.entries(SCRIM_FORMATS)}
          defaultValue="BO3"
        />
        <FieldRow>
          <RankSelect
            id="rango_min_id"
            name="rango_min_id"
            label="Rango buscado: desde"
            ranks={ranks}
            edge="min"
            emptyLabel="Cualquiera"
          />
          <RankSelect
            id="rango_max_id"
            name="rango_max_id"
            label="Rango buscado: hasta"
            ranks={ranks}
            edge="max"
            emptyLabel="Cualquiera"
          />
        </FieldRow>
      </FormSection>
    </ActionForm>
  );
}

export default function PublishScrimPage() {
  return (
    <>
      <SiteHeader />
      <FormPage
        title="Publicar scrim"
        description="Tu equipo propone un horario; otro equipo la acepta, tal cual o con cambios, y tú confirmas."
        back={{ href: "/scrims", label: "Scrims" }}
      >
        <Deferred fallback={<FormSkeleton sections={2} fields={4} />}>
          <PublishForm />
        </Deferred>
      </FormPage>
    </>
  );
}
