import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  appealMatch,
  checkIn,
  correctMatch,
  resolveAppeal,
  resolveMatch,
  scheduleMatch,
} from "@/app/torneos/match-actions";
import { SelectField } from "@/components/form-fields";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DateTimeField, LocalDateTime } from "@/components/local-time";
import { ActionForm } from "@/components/action-form";
import { ReasonField } from "@/components/reason-field";
import { ReportForm } from "@/components/report-form";
import { ResultFields } from "@/components/result-fields";
import { DetailColumns } from "@/components/detail-columns";
import { Detail, DetailList } from "@/components/detail-list";
import { SiteHeader } from "@/components/site-header";
import { logoUrl } from "@/lib/storage-url";
import { TeamBadge } from "@/components/team-badge";
import { TeamName } from "@/components/team-name";
import { TournamentDate } from "@/components/tournament-date";
import { getSession, isAdmin } from "@/lib/auth/session";
import { ID_PATTERN } from "@/lib/slug";
import { getMyTeams } from "@/lib/teams/queries";
import {
  describeMatchState,
  formatScore,
  stageRoundName,
  checkInWindow,
} from "@/lib/tournaments/match";
import {
  getBracket,
  getCaptureUrls,
  getAppeals,
  getCheckIns,
  getMatch,
  getMatchReports,
  type Match,
} from "@/lib/tournaments/match-queries";
import { getTournament } from "@/lib/tournaments/queries";
import { DetailHeadingSkeleton, DetailSkeleton, MediaBone } from "@/components/page-skeletons";
import { Deferred, Skeleton, SkeletonCard } from "@/components/ui/skeleton";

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

const APPEAL_TYPES = { resultado: "El resultado", otro: "Otro problema" } as const;
const APPEAL_STATES = {
  abierta: "Abierta",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
} as const;


function ScoreSide({ match, side }: { match: Match; side: Match["a"] }) {
  if (!side) return <span className="text-center text-muted-foreground">Por definir</span>;
  const won = side.participantId === match.winnerId;
  return (
    <Link
      href={`/equipos/${side.team.slug}`}
      className="grid justify-items-center gap-2 text-center font-semibold [overflow-wrap:anywhere] hover:underline"
    >
      <TeamBadge name={side.team.nombre} logoUrl={logoUrl(side.team.logo_ruta)} size={56} />
      <span>
        <TeamName name={side.team.nombre} tag={side.team.tag} />
        {/* El renglón existe siempre para que los dos lados queden parejos. */}
        <span className="block min-h-4 text-xs font-medium text-primary">
          {won && "Ganó"}
        </span>
      </span>
    </Link>
  );
}

/** Los dos equipos frente a frente, con el marcador si ya lo hay. */
function Scoreboard({ match }: { match: Match }) {
  const { juegos_a: a, juegos_b: b } = match;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 rounded-xl border bg-card p-6">
      <ScoreSide match={match} side={match.a} />
      <div className="text-center">
        {!match.por_ausencia && a !== null && b !== null ? (
          <span className="text-4xl font-bold tabular-nums">
            {a} <span className="text-muted-foreground">–</span> {b}
          </span>
        ) : (
          <span className="text-xl font-semibold text-muted-foreground">
            {match.por_ausencia ? "W.O." : "vs"}
          </span>
        )}
      </div>
      <ScoreSide match={match} side={match.b} />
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
    teams.filter(({ canReport }) => canReport).map(({ team }) => team.id),
  );
  const mySide = [match.a, match.b].find((side) => side && captained.has(side.team.id));
  const isOpen = match.state === "listo" || match.state === "en_revision";
  const totalRounds = Math.max(
    ...bracket
      .filter(({ stageId, bracket: side }) => stageId === match.stageId && side === match.bracket)
      .map(({ round }) => round),
  );
  const [checkIns, appeals] = await Promise.all([
    getCheckIns(match.id),
    mySide || canManage ? getAppeals(match.id) : [],
  ]);
  const canAppeal =
    mySide != null &&
    tournament.state === "en_curso" &&
    match.state !== "bye" &&
    !appeals.some(
      ({ participantId, state }) =>
        participantId === mySide.participantId && state === "abierta",
    );
  const checkInMoment = checkInWindow(match, new Date());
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
        <h1 className="break-words text-3xl font-bold tracking-tight">{title(match)}</h1>
        <p className="font-medium text-primary">
          {describeMatchState(match.state, match.reviewReason)}
        </p>
      </div>
      <DetailColumns
        side={
          <>
          <section aria-labelledby="detalles" className="grid gap-3">
            <h2 id="detalles" className="text-xl font-semibold">
              Detalles
            </h2>
            <DetailList>
              <Detail label="Ronda">{stageRoundName(match, totalRounds)}</Detail>
              <Detail label="Formato">{BEST_OF(match.bestOf)}</Detail>
              {match.scheduledAt && (
                <Detail label="Programado">
                  <TournamentDate iso={match.scheduledAt} />
                </Detail>
              )}
              {score && <Detail label="Marcador">{score}</Detail>}
              {match.winnerId && (
                <Detail label="Ganador">{sideName(match, match.winnerId)}</Detail>
              )}
              {match.state === "listo" && match.deadline && (
                <Detail label="Reportar antes de">
                  <TournamentDate iso={match.deadline} />
                </Detail>
              )}
            </DetailList>
            {match.state === "listo" && (
              <p className="text-sm text-muted-foreground">
                Tienen 15 minutos para empezar y 1 hora por partida. Después, cada
                equipo reporta el resultado en 10 minutos. Si los dos reportes
                coinciden se confirma; si no, lo revisa un admin.
              </p>
            )}
          </section>
          {match.state === "listo" && match.a && match.b && (
            <section aria-labelledby="checkin" className="grid gap-3">
              <h2 id="checkin" className="text-xl font-semibold">
                Check-in
              </h2>
              <p className="text-sm text-muted-foreground">
                {match.scheduledAt
                  ? "Cada equipo hace check-in para el partido. Si uno no lo hace a tiempo, pierde por ausencia; si ninguno, lo decide un admin."
                  : "Cada equipo hace check-in para el partido. Como no tiene hora programada, si algún equipo no lo hace a tiempo, lo decide un admin."}{" "}
                Reportar el resultado también cuenta como check-in.
              </p>
              {match.checkInOpensAt && match.checkInClosesAt && (
                <p className="text-sm">
                  Abre: <LocalDateTime iso={match.checkInOpensAt} />. Cierra:{" "}
                  <LocalDateTime iso={match.checkInClosesAt} />.
                </p>
              )}
              <ul className="divide-y rounded-xl border">
                {[match.a, match.b].map((side) => (
                  <li
                    key={side.participantId}
                    className="flex flex-wrap justify-between gap-x-4 gap-y-1 p-4"
                  >
                    <span className="break-words font-medium">{side.team.nombre}</span>
                    <span
                      className={
                        checkIns.has(side.participantId)
                          ? "text-sm font-semibold"
                          : "text-sm text-muted-foreground"
                      }
                    >
                      {checkIns.has(side.participantId) ? "Hizo check-in" : "Pendiente"}
                    </span>
                  </li>
                ))}
              </ul>
              {mySide && !checkIns.has(mySide.participantId) && checkInMoment === "abierto" && (
                <ActionForm action={checkIn} submitLabel="Hacer check-in">
                  <input type="hidden" name="partido_id" value={match.id} />
                </ActionForm>
              )}
              {mySide &&
                !checkIns.has(mySide.participantId) &&
                checkInMoment === "antes" &&
                match.checkInOpensAt && (
                  <p className="text-sm">
                    Podrás hacer check-in desde el{" "}
                    <LocalDateTime iso={match.checkInOpensAt} />.
                  </p>
                )}
            </section>
          )}
          </>
        }
      >
        <Scoreboard match={match} />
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
        {(appeals.length > 0 || canAppeal) && (
          <section aria-labelledby="apelaciones" className="grid gap-3">
            <h2 id="apelaciones" className="text-xl font-semibold">
              Apelaciones
            </h2>
            {appeals.length > 0 && (
              <ul className="divide-y rounded-xl border">
                {appeals.map((appeal) => (
                  <li key={appeal.id} className="grid gap-2 p-4">
                    <p className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                      <span className="font-semibold">
                        {sideName(match, appeal.participantId)} ·{" "}
                        {APPEAL_TYPES[appeal.type]}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {APPEAL_STATES[appeal.state]}
                      </span>
                    </p>
                    <p className="whitespace-pre-line break-words">{appeal.description}</p>
                    {appeal.answer && (
                      <p className="break-words rounded-md bg-muted p-3 text-sm">
                        <span className="font-semibold">Respuesta del admin:</span>{" "}
                        {appeal.answer}
                      </p>
                    )}
                    {canManage && appeal.state === "abierta" && (
                      <ActionForm action={resolveAppeal} submitLabel="Resolver apelación">
                        <input type="hidden" name="apelacion_id" value={appeal.id} />
                        <SelectField
                          name="aceptar"
                          id={`aceptar-${appeal.id}`}
                          label="Decisión"
                          options={[
                            ["false", "Rechazar"],
                            ["true", "Aceptar"],
                          ]}
                        />
                        <div className="grid gap-2">
                          <Label htmlFor={`respuesta-${appeal.id}`}>Respuesta</Label>
                          <Textarea
                            id={`respuesta-${appeal.id}`}
                            name="respuesta"
                            rows={3}
                            maxLength={2000}
                            required
                          />
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Si aceptarla cambia el resultado, corrígelo con «Corregir
                          resultado».
                        </p>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canAppeal && (
              <ActionForm action={appealMatch} submitLabel="Enviar apelación">
                <input type="hidden" name="partido_id" value={match.id} />
                <SelectField
                  name="tipo"
                  id="tipo-apelacion"
                  label="¿De qué es?"
                  options={Object.entries(APPEAL_TYPES)}
                />
                <div className="grid gap-2">
                  <Label htmlFor="descripcion-apelacion">Qué pasó</Label>
                  <Textarea
                    id="descripcion-apelacion"
                    name="descripcion"
                    rows={4}
                    minLength={10}
                    maxLength={2000}
                    required
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  La ven tu rival y los admins. Un admin la acepta o la rechaza con
                  una respuesta.
                </p>
              </ActionForm>
            )}
          </section>
        )}
        {canManage &&
          tournament.state === "en_curso" &&
          match.state !== "confirmado" &&
          match.state !== "bye" && (
            <section aria-labelledby="programar" className="grid gap-3">
              <h2 id="programar" className="text-xl font-semibold">
                Programar partido
              </h2>
              <p className="text-sm text-muted-foreground">
                Sale en el calendario del torneo. Si el partido ya está listo, el
                plazo para jugarlo y reportarlo cuenta desde esta hora. Vacío, se
                quita.
              </p>
              <ActionForm action={scheduleMatch} submitLabel="Guardar hora">
                <input type="hidden" name="partido_id" value={match.id} />
                <DateTimeField
                  name="programado_en"
                  label="Fecha y hora"
                  defaultIso={match.scheduledAt ?? undefined}
                  optional
                />
              </ActionForm>
            </section>
          )}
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
      </DetailColumns>
    </>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function MatchSkeleton() {
  return (
    <>
      <DetailHeadingSkeleton />
      <DetailSkeleton
        details={6}
        lead={
          <SkeletonCard className="flex items-center justify-between gap-6 p-6">
            <MediaBone className="size-14 rounded-xl" />
            <Skeleton className="h-8 w-24" />
            <MediaBone className="size-14 rounded-xl" />
          </SkeletonCard>
        }
      />
    </>
  );
}

export default function MatchPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <Deferred fallback={<MatchSkeleton />}>
          <MatchContent params={params} />
        </Deferred>
      </main>
    </>
  );
}
