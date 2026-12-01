import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RegistrationReview } from "@/components/registration-review";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth/session";
import { getMyTeams } from "@/lib/teams/queries";
import { formatRankRange } from "@/lib/tournaments/format";
import { getTournament, type Tournament } from "@/lib/tournaments/queries";
import { getRegistrations } from "@/lib/tournaments/registration-queries";
import { describeStatus, isOpen } from "@/lib/tournaments/status";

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
    <section
      key={team.id}
      aria-labelledby={`equipo-${team.id}`}
      className="grid gap-3"
    >
      <h2
        id={`equipo-${team.id}`}
        className="break-words text-xl font-semibold"
      >
        {team.nombre}
      </h2>
      {registered.has(team.id) ? (
        <p>Ya está inscrito.</p>
      ) : isFull ? (
        <p>Ya no hay lugares.</p>
      ) : (
        <RegistrationReview tournament={tournament} team={team} />
      )}
    </section>
  ));
}

async function Registration({ params }: { params: Params }) {
  const { userId } = await requireProfile();
  const tournament = await getTournament((await params).slug);
  if (!tournament?.isPublished) notFound();
  const now = new Date();

  return (
    <>
      <div className="grid gap-2">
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
          {formatRankRange(tournament.minRank, tournament.maxRank)}.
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
      <main className="mx-auto grid w-full max-w-3xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Inscribir equipo</h1>
        <Suspense fallback={<p>Cargando…</p>}>
          <Registration params={params} />
        </Suspense>
      </main>
    </>
  );
}
