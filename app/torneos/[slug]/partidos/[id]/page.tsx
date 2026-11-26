import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { correctMatch, resolveMatch } from "@/app/torneos/match-actions";
import { ActionForm } from "@/components/action-form";
import { ReasonField } from "@/components/reason-field";
import { ReportForm } from "@/components/report-form";
import { ResultFields } from "@/components/result-fields";
import { SiteHeader } from "@/components/site-header";
import { TournamentDate } from "@/components/tournament-date";
import { getSession, isAdmin } from "@/lib/auth/session";
import { ID_PATTERN } from "@/lib/slug";
import { getMyTeams } from "@/lib/teams/queries";
import {
  describeMatchState,
  formatScore,
  stageRoundName,
} from "@/lib/tournaments/match";
import {
  getBracket,
  getCaptureUrls,
  getMatch,
  getMatchReports,
  type Match,
} from "@/lib/tournaments/match-queries";
import { getTournament } from "@/lib/tournaments/queries";

type Params = Promise<{ slug: string; id: string }>;

const BEST_OF = (bestOf: number) => `Al mejor de ${bestOf}`;

/** El partido y su torneo; null si no existe o no es de ese torneo. */
async function readMatch(params: Params) {
  const { slug, id } = await params;
  if (!ID_PATTERN.test(id)) return null;
  const [tournament, session] = await Promise.all([getTournament(slug), getSession()]);
  if (!tournament) return null;
  const match = await getMatch(Number(id), session !== null);
  if (!match || match.tournamentId !== tournament.id) return null;
  return { tournament, match, session };
}

function title({ a, b }: Match) {
  return `${a?.team.nombre ?? "Por definir"} contra ${b?.team.nombre ?? "Por definir"}`;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const found = await readMatch(params);
  if (!found) return { title: "Partido no encontrado" };
  return {
    title: `${title(found.match)} · ${found.tournament.name}`,
    description: `Partido del torneo ${found.tournament.name}.`,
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

function sideName(match: Match, participantId: number) {
  return [match.a, match.b].find((side) => side?.participantId === participantId)
    ?.team.nombre;
}

function Reports({
  match,
  reports,
  captures,
}: {
  match: Match;
  reports: Awaited<ReturnType<typeof getMatchReports>>;
  captures: Map<string, string>;
}) {
  if (reports.length === 0) return null;
  return (
    <section aria-labelledby="reportes" className="grid gap-3">
      <h2 id="reportes" className="text-xl font-semibold">
        Reportes
      </h2>
      <ul className="divide-y rounded-xl border">
        {reports.map((report) => (
          <li key={report.participantId} className="grid gap-1 p-4">
            <p className="break-words font-medium">
              {sideName(match, report.participantId)} reportó
            </p>
            <p className="break-words text-sm">
              Ganó {sideName(match, report.winnerId)} · {formatScore(report)}
            </p>
            <p className="text-sm text-muted-foreground">
              <TournamentDate iso={report.createdAt} />
            </p>
            {report.capturePath && captures.has(report.capturePath) && (
              <a
                href={captures.get(report.capturePath)}
                target="_blank"
                rel="noreferrer"
                className="w-fit text-sm underline underline-offset-4"
              >
                Ver captura
                <span className="sr-only">
                  {" "}de {sideName(match, report.participantId)} (se abre en otra pestaña)
                </span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

async function MatchContent({ params }: { params: Params }) {
  const found = await readMatch(params);
  if (!found) notFound();
  const { tournament, match, session } = found;
  const [bracket, teams, canManage] = await Promise.all([
    getBracket(tournament.id),
    session?.profile ? getMyTeams(session.userId) : [],
    isAdmin(),
  ]);

  const captained = new Set(
    teams.filter(({ isCaptain }) => isCaptain).map(({ team }) => team.id),
  );
  const mySide = [match.a, match.b].find((side) => side && captained.has(side.team.id));
  const isOpen = match.state === "listo" || match.state === "en_revision";
  const totalRounds = Math.max(
    ...bracket
      .filter(({ stageId, bracket: side }) => stageId === match.stageId && side === match.bracket)
      .map(({ round }) => round),
  );
  const showReports = (mySide !== undefined || canManage) && match.state !== "bye";
  const reports = showReports ? await getMatchReports(match.id) : [];
  const captures = await getCaptureUrls(
    reports.map(({ capturePath }) => capturePath).filter((path) => path !== null),
  );
  const canCorrect =
    canManage && match.state === "confirmado" && tournament.state === "en_curso";
  const hasReported = reports.some(
    ({ participantId }) => participantId === mySide?.participantId,
  );
  const score = formatScore(match);

  return (
    <>
      <div className="grid gap-1">
        <p>
          <Link
            href={`/torneos/${tournament.slug}`}
            className="break-words underline underline-offset-4"
          >
            {tournament.name}
          </Link>
        </p>
        <h1 className="break-words text-3xl font-bold">{title(match)}</h1>
        <p className="font-medium text-primary">
          {describeMatchState(match.state, match.reviewReason)}
        </p>
      </div>
      <section aria-labelledby="detalles" className="grid gap-3">
        <h2 id="detalles" className="text-xl font-semibold">
          Detalles
        </h2>
        <dl className="divide-y rounded-xl border">
          <Detail label="Ronda">{stageRoundName(match, totalRounds)}</Detail>
          <Detail label="Formato">{BEST_OF(match.bestOf)}</Detail>
          {score && <Detail label="Marcador">{score}</Detail>}
          {match.winnerId && (
            <Detail label="Ganador">{sideName(match, match.winnerId)}</Detail>
          )}
          {match.state === "listo" && match.deadline && (
            <Detail label="Reportar antes de">
              <TournamentDate iso={match.deadline} />
            </Detail>
          )}
        </dl>
        {match.state === "listo" && (
          <p className="text-sm text-muted-foreground">
            Tienen 15 minutos para empezar y 1 hora por partida. Después, cada
            capitán reporta el resultado en 10 minutos. Si los dos reportes
            coinciden se confirma; si no, lo revisa un admin.
          </p>
        )}
      </section>
      {mySide && isOpen && !hasReported && (
        <section aria-labelledby="reportar" className="grid gap-3">
          <h2 id="reportar" className="text-xl font-semibold">
            Reportar resultado
          </h2>
          <ReportForm matchId={match.id}>
            <ResultFields match={match} idPrefix="reporte" />
          </ReportForm>
        </section>
      )}
      {mySide && hasReported && isOpen && (
        <p>Tu equipo ya reportó. Falta el reporte del rival o la revisión de un admin.</p>
      )}
      <Reports match={match} reports={reports} captures={captures} />
      {canManage && isOpen && (
        <section aria-labelledby="resolver" className="grid gap-3">
          <h2 id="resolver" className="text-xl font-semibold">
            Resolver como admin
          </h2>
          <ActionForm action={resolveMatch} submitLabel="Resolver partido">
            <ResultFields match={match} idPrefix="resolver" />
            <ReasonField id="motivo-resolver" />
          </ActionForm>
        </section>
      )}
      {canCorrect && (
        <section aria-labelledby="corregir" className="grid gap-3">
          <h2 id="corregir" className="text-xl font-semibold">
            Corregir resultado
          </h2>
          <p className="text-sm text-muted-foreground">
            Solo mientras el partido siguiente no se haya jugado ni reportado.
            Si cambia el ganador, también cambia quién avanza.
          </p>
          <ActionForm action={correctMatch} submitLabel="Corregir resultado">
            <ResultFields match={match} idPrefix="corregir" />
            <ReasonField id="motivo-corregir" />
          </ActionForm>
        </section>
      )}
    </>
  );
}

export default function MatchPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-2xl gap-8 px-5 py-12">
        <Suspense fallback={<p>Cargando…</p>}>
          <MatchContent params={params} />
        </Suspense>
      </main>
    </>
  );
}
