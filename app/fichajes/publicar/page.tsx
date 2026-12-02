import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormPage } from "@/components/form-page";
import { FormSection } from "@/components/form-section";
import { SiteHeader } from "@/components/site-header";
import { AdForm } from "@/components/transfers/ad-form";
import { ListingForm } from "@/components/transfers/listing-form";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth/session";
import { getServers } from "@/lib/servers";
import { getMyTeams } from "@/lib/teams/queries";
import { getRanks } from "@/lib/tournaments/queries";
import { getMyListing, getTeamAd } from "@/lib/transfers/queries";

export const metadata: Metadata = { title: "Publicar en fichajes" };

async function Publish() {
  const { userId } = await requireProfile();
  const [listing, servers, teams, ranks] = await Promise.all([
    getMyListing(userId),
    getServers(),
    getMyTeams(userId),
    getRanks(),
  ]);
  const managed = teams.filter(({ canManage }) => canManage);
  const ads = await Promise.all(managed.map(({ team }) => getTeamAd(team.id)));

  return (
    <>
      <ListingForm listing={listing} servers={servers} />
      {managed.length === 0 ? (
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
      ) : (
        managed.map(({ team }, index) => (
          <AdForm
            key={team.id}
            teamId={team.id}
            teamName={team.nombre}
            ad={ads[index]}
            servers={servers}
            teamServers={team.servers}
            ranks={ranks}
          />
        ))
      )}
    </>
  );
}

export default function PublishTransfersPage() {
  return (
    <>
      <SiteHeader />
      <FormPage
        title="Publicar en fichajes"
        description="Tu ficha si buscas equipo, o el anuncio de tu equipo si buscan jugadores. Lo que publiques aparece en Fichajes."
        back={{ href: "/fichajes", label: "Fichajes" }}
      >
        <Suspense fallback={<p className="py-8">Cargando…</p>}>
          <Publish />
        </Suspense>
      </FormPage>
    </>
  );
}
