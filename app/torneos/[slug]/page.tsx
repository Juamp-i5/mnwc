import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RegistrationList } from "@/components/registration-list";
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
  formatRankRange,
  hasPrizePool,
} from "@/lib/tournaments/format";
import { getTournament } from "@/lib/tournaments/queries";
import { FORMATS, SCHEDULES } from "@/lib/tournaments/options";
import { describeStatus, isOpen } from "@/lib/tournaments/status";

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

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 p-4 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

async function TournamentContent({ params }: { params: Params }) {
  const [tournament, canManage] = await Promise.all([
    params.then(({ slug }) => getTournament(slug)),
    isAdmin(),
  ]);
  if (!tournament) notFound();
  const now = new Date();

  return (
    <>
      <div className="grid gap-1">
        <h1 className="break-words text-3xl font-bold">{tournament.name}</h1>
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
      {tournament.description && (
        <p className="whitespace-pre-line break-words">
          {tournament.description}
        </p>
      )}
      <section aria-labelledby="detalles" className="grid gap-3">
        <h2 id="detalles" className="text-xl font-semibold">
          Detalles
        </h2>
        <dl className="divide-y rounded-xl border">
          <Detail label="Formato">{FORMATS[tournament.format]}</Detail>
          {tournament.groupSize && (
            <Detail label="Grupos">
              De {tournament.groupSize} equipos; pasan{" "}
              {tournament.groupQualifiers} por grupo
            </Detail>
          )}
          <Detail label="Región">{tournament.region}</Detail>
          <Detail label="Rango">
            {formatRankRange(tournament.minRank, tournament.maxRank)}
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
        </dl>
      </section>
      <TournamentProgress tournament={tournament} canManage={canManage} />
      {tournament.isPublished && (
        <RegistrationList tournament={tournament} isAdmin={canManage} />
      )}
      {canManage && <TournamentAdmin {...tournament} />}
    </>
  );
}

export default function TournamentPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-2xl gap-8 px-5 py-12">
        <Suspense fallback={<p>Cargando…</p>}>
          <TournamentContent params={params} />
        </Suspense>
      </main>
    </>
  );
}
