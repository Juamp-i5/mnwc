import type { Metadata } from "next";
import Link from "next/link";
import { FormPage } from "@/components/form-page";
import { FormSection } from "@/components/form-section";
import { SiteHeader } from "@/components/site-header";
import { AdForm } from "@/components/transfers/ad-form";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth/session";
import { getServers } from "@/lib/servers";
import { getMyTeams } from "@/lib/teams/queries";
import { getRanks } from "@/lib/tournaments/queries";
import { getTeamAd } from "@/lib/transfers/queries";
import { FormSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Crear anuncio de equipo" };

async function Ads() {
  const { userId } = await requireProfile();
  const [servers, teams, ranks] = await Promise.all([getServers(), getMyTeams(userId), getRanks()]);
  const managed = teams.filter(({ canManage }) => canManage);
  const ads = await Promise.all(managed.map(({ team }) => getTeamAd(team.id)));

  if (managed.length === 0) {
    return (
      <FormSection
        id="busco-jugadores"
        title="Busco jugadores"
        description="El anuncio de un equipo lo publica su propietario o un manager."
      >
        <p className="text-sm text-muted-foreground">
          No administras ningún equipo. Crea uno para buscar jugadores.
        </p>
        <div>
          <Button asChild variant="outline">
            <Link href="/equipos/crear">Crear equipo</Link>
          </Button>
        </div>
      </FormSection>
    );
  }
  return managed.map(({ team }, index) => (
    <AdForm
      key={team.id}
      teamId={team.id}
      teamName={team.nombre}
      ad={ads[index]}
      servers={servers}
      teamServers={team.servers}
      ranks={ranks}
    />
  ));
}

export default function AdPage() {
  return (
    <>
      <SiteHeader />
      <FormPage
        title="Crear anuncio de equipo"
        description="Si tu equipo busca jugadores: el anuncio aparece en Fichajes › Equipos. Lo publica el propietario o un manager."
        back={{ href: "/fichajes?ver=equipos", label: "Equipos" }}
      >
        <Deferred fallback={<FormSkeleton sections={1} fields={5} />}>
          <Ads />
        </Deferred>
      </FormPage>
    </>
  );
}
