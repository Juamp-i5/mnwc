import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RegistrationList } from "@/components/registration-list";
import { DetailColumns } from "@/components/detail-columns";
import { Detail, DetailList } from "@/components/detail-list";
import { SiteHeader } from "@/components/site-header";
import { TournamentAdmin } from "@/components/tournament-admin";
import { TournamentDate } from "@/components/tournament-date";
import { TournamentProgress } from "@/components/tournament-progress";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/lib/auth/session";
import {
  formatEntryFee,
  formatPercent,
  formatPrizePool,
  hasPrizePool,
} from "@/lib/tournaments/format";
import { createClient } from "@/lib/supabase/server";
import { COVER_BUCKET } from "@/lib/tournaments/cover";
import { getOpenAppeals } from "@/lib/tournaments/match-queries";
import { getTournament } from "@/lib/tournaments/queries";
import { FORMATS, SCHEDULES } from "@/lib/tournaments/options";
import { describeStatus, isOpen } from "@/lib/tournaments/status";
import { RankRange } from "@/components/rank-label";
import { DetailHeadingSkeleton, DetailSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const tournament = await getTournament((await params).slug);
  if (!tournament) return { title: "Torneo no encontrado" };
  return {
    title: tournament.name,
    description: `Torneo de ${FORMATS[tournament.format].toLowerCase()} en la región ${tournament.region}.`,
    robots: tournament.isPublished ? undefined : { index: false },
  };
}


/** Para el admin: las apelaciones que esperan respuesta, de la más vieja a la más nueva. */
async function OpenAppeals({ tournamentId, slug }: { tournamentId: number; slug: string }) {
  const appeals = await getOpenAppeals(tournamentId);
  return (
    <section aria-labelledby="apelaciones-abiertas" className="grid gap-3">
      <h2 id="apelaciones-abiertas" className="text-xl font-semibold">
        Apelaciones abiertas ({appeals.length})
      </h2>
      {appeals.length === 0 ? (
        <p className="text-muted-foreground">No hay apelaciones por resolver.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {appeals.map(({ id, matchId, type, createdAt }) => (
            <li key={id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 p-4">
              <Link
                href={`/torneos/${slug}/partidos/${matchId}`}
                className="font-semibold underline-offset-4 hover:underline"
              >
                {type === "resultado" ? "Por el resultado" : "Por otro problema"}
              </Link>
              <span className="text-sm text-muted-foreground">
                <TournamentDate iso={createdAt} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function TournamentContent({ params }: { params: Params }) {
  const [tournament, canManage] = await Promise.all([
    params.then(({ slug }) => getTournament(slug)),
    isAdmin(),
  ]);
  if (!tournament) notFound();
  const now = new Date();
  const coverUrl =
    tournament.coverPath &&
    (await createClient()).storage.from(COVER_BUCKET).getPublicUrl(tournament.coverPath)
      .data.publicUrl;

  return (
    <>
      {coverUrl && (
        // Sin optimizar: viene de Storage, ya limitada a 2 MB.
        <Image
          src={coverUrl}
          alt={`Portada de ${tournament.name}`}
          width={1200}
          height={400}
          unoptimized
          priority
          className="aspect-[3/1] w-full rounded-xl border object-cover"
        />
      )}
      <div className="grid gap-1">
        <h1 className="break-words text-3xl font-bold tracking-tight">{tournament.name}</h1>
        <p className="font-medium text-primary">
          {describeStatus(tournament, now)}
        </p>
      </div>
      {isOpen(tournament, now) &&
        (tournament.registered < tournament.capacity ? (
          <div>
            <Button asChild>
              <Link href={`/torneos/${tournament.slug}/inscribir`}>
                Inscribir equipo
              </Link>
            </Button>
          </div>
        ) : (
          <p>Ya no hay lugares.</p>
        ))}
      <DetailColumns
        side={
          <>
          <section aria-labelledby="detalles" className="grid gap-3">
            <h2 id="detalles" className="text-xl font-semibold">
              Detalles
            </h2>
            <DetailList>
              <Detail label="Formato">{FORMATS[tournament.format]}</Detail>
              {tournament.groupSize && (
                <Detail label="Grupos">
                  De {tournament.groupSize} equipos; pasan{" "}
                  {tournament.groupQualifiers} por grupo
                </Detail>
              )}
              <Detail label="Región">{tournament.region}</Detail>
              <Detail label="Rango">
                <RankRange min={tournament.minRank} max={tournament.maxRank} />
              </Detail>
              <Detail label="Equipos">
                De {tournament.minimum} a {tournament.capacity}
              </Detail>
              <Detail label="Inscripción">{formatEntryFee(tournament.entryFee)}</Detail>
              <Detail label="Abre la inscripción">
                <TournamentDate iso={tournament.opensAt} />
              </Detail>
              <Detail label="Cierra la inscripción">
                <TournamentDate iso={tournament.closesAt} />
              </Detail>
              <Detail label="Empieza">
                <TournamentDate iso={tournament.startsAt} />
              </Detail>
              {tournament.endsAt && (
                <Detail label="Termina">
                  <TournamentDate iso={tournament.endsAt} />
                </Detail>
              )}
              <Detail label="Horario">{SCHEDULES[tournament.schedule]}</Detail>
              <Detail label="Bolsa">
                {formatPrizePool(tournament.pool)}
                {hasPrizePool(tournament.pool) && (
                  <ul className="text-sm text-muted-foreground">
                    {tournament.prizes.map(({ place, share }) => (
                      <li key={place}>
                        {place}.º lugar: {formatPercent(share)}
                      </li>
                    ))}
                  </ul>
                )}
              </Detail>
            </DetailList>
          </section>
          </>
        }
      >
        {tournament.description && (
          <p className="whitespace-pre-line break-words">
            {tournament.description}
          </p>
        )}
        <TournamentProgress tournament={tournament} canManage={canManage} />
        {tournament.isPublished && (
          <RegistrationList tournament={tournament} isAdmin={canManage} />
        )}
        {canManage && tournament.state === "en_curso" && (
          <OpenAppeals tournamentId={tournament.id} slug={tournament.slug} />
        )}
      </DetailColumns>
      {canManage && <TournamentAdmin {...tournament} />}
    </>
  );
}

export default function TournamentPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <Deferred fallback={<><DetailHeadingSkeleton /><DetailSkeleton sections={3} details={8} /></>}>
          <TournamentContent params={params} />
        </Deferred>
      </main>
    </>
  );
}
