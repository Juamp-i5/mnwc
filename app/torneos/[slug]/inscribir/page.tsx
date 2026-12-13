import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RegistrationReview } from "@/components/registration-review";
import { FormPage } from "@/components/form-page";
import { FormSection } from "@/components/form-section";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth/session";
import { getMyTeams } from "@/lib/teams/queries";
import { getTournament, type Tournament } from "@/lib/tournaments/queries";
import { getRegistrations } from "@/lib/tournaments/registration-queries";
import { describeStatus, isOpen } from "@/lib/tournaments/status";
import { RankRange } from "@/components/rank-label";
import { FormSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Inscribir equipo" };

type Params = Promise<{ slug: string }>;

async function CaptainTeams({
  tournament,
  userId,
}: {
  tournament: Tournament;
  userId: string;
}) {
  const [teams, registrations] = await Promise.all([
    getMyTeams(userId),
    getRegistrations(tournament.id),
  ]);
  const captained = teams.filter(({ canManage }) => canManage);
  if (captained.length === 0) {
    return (
      <div className="grid justify-items-start gap-3">
        <p>No eres propietario ni manager de ningún equipo.</p>
        <Button asChild>
          <Link href="/equipos/crear">Crear equipo</Link>
        </Button>
      </div>
    );
  }

  const registered = new Set(registrations.map(({ team }) => team.id));
  const isFull = registrations.length >= tournament.capacity;

  return captained.map(({ team }) => (
    <FormSection
      key={team.id}
      id={`equipo-${team.id}`}
      title={team.nombre}
      description="Revisa quién juega y confirma la inscripción."
    >
      {registered.has(team.id) ? (
        <p>Ya está inscrito.</p>
      ) : isFull ? (
        <p>Ya no hay lugares.</p>
      ) : (
        <RegistrationReview tournament={tournament} team={team} />
      )}
    </FormSection>
  ));
}

async function Registration({ params }: { params: Params }) {
  const { userId } = await requireProfile();
  const tournament = await getTournament((await params).slug);
  if (!tournament?.isPublished) notFound();
  const now = new Date();

  return (
    <>
      <div className="grid gap-2 border-b py-6">
        <p>
          <Link
            href={`/torneos/${tournament.slug}`}
            className="break-words underline underline-offset-4"
          >
            {tournament.name}
          </Link>
        </p>
        <p className="text-muted-foreground">
          Se necesitan 5 titulares con una cuenta de Riot vinculada y un rango
          permitido. Los suplentes que no cumplan quedan fuera. Rango:{" "}
          <RankRange min={tournament.minRank} max={tournament.maxRank} />.
        </p>
      </div>
      {isOpen(tournament, now) ? (
        <CaptainTeams tournament={tournament} userId={userId} />
      ) : (
        <p>{describeStatus(tournament, now)}</p>
      )}
    </>
  );
}

export default function RegisterPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <FormPage title="Inscribir equipo">
        <Deferred fallback={<FormSkeleton sections={1} fields={3} />}>
          <Registration params={params} />
        </Deferred>
      </FormPage>
    </>
  );
}
