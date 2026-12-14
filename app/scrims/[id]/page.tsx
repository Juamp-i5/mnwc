import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScrimActions } from "@/components/scrim-actions";
import { describeSummary, scrimTitle } from "@/components/scrim-card";
import { DetailColumns } from "@/components/detail-columns";
import { Detail, DetailList } from "@/components/detail-list";
import { OpenChatButton } from "@/components/messages/open-chat-button";
import { SiteHeader } from "@/components/site-header";
import { TeamBadge } from "@/components/team-badge";
import { openScrimChat } from "@/app/mensajes/actions";
import { rateScrim } from "@/app/scrims/actions";
import { ActionForm } from "@/components/action-form";
import { InputField } from "@/components/form-fields";
import { LocalTimeRange } from "@/components/local-time";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { logoUrl } from "@/lib/storage-url";
import { getSession, isAdmin } from "@/lib/auth/session";
import {
  getScrim,
  getScrimContact,
  getScrimReviews,
  type Scrim,
} from "@/lib/scrims/queries";
import { describeServers, SCRIM_FORMATS, scrimView } from "@/lib/scrims/status";
import { ID_PATTERN } from "@/lib/slug";
import { getMyTeams } from "@/lib/teams/queries";
import { getTeamSummaries, type TeamSummary } from "@/lib/teams/summary";
import { RankRange } from "@/components/rank-label";
import { DetailHeadingSkeleton, DetailSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

type Params = Promise<{ id: string }>;

async function readScrim(params: Params) {
  const { id } = await params;
  return ID_PATTERN.test(id) ? getScrim(Number(id)) : null;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const scrim = await readScrim(params);
  if (!scrim) return { title: "Scrim no encontrada" };
  return {
    title: `Scrim de ${scrim.host.nombre}`,
    description: `Scrim ${SCRIM_FORMATS[scrim.format].toLowerCase()} en ${describeServers(scrim)}.`,
  };
}


/** Calificación y rango promedio, debajo del nombre del equipo. */
function TeamFacts({ summary }: { summary?: TeamSummary }) {
  const text = describeSummary(summary);
  return text ? <span className="block text-sm text-muted-foreground">{text}</span> : null;
}

function TeamLink({
  team,
}: {
  team: { nombre: string; slug: string; logo_ruta: string | null };
}) {
  return (
    <Link
      href={`/equipos/${team.slug}`}
      className="inline-flex items-center gap-2 underline underline-offset-4"
    >
      <TeamBadge name={team.nombre} logoUrl={logoUrl(team.logo_ruta)} size={24} />
      {team.nombre}
    </Link>
  );
}

async function Contact({
  scrim,
  role,
}: {
  scrim: Scrim;
  role: "anfitrion" | "rival";
}) {
  const contact = await getScrimContact(scrim.id);
  const other = role === "anfitrion" ? scrim.rival : scrim.host;
  if (!contact || !other) return null;

  return (
    <section aria-labelledby="contacto" className="grid gap-3">
      <h2 id="contacto" className="text-xl font-semibold">
        Contacto
      </h2>
      <p className="break-words">
        Propietario de <TeamLink team={other} />: {contact.username}.
      </p>
      {contact.discordUsername && contact.discordId ? (
        <p className="break-words">
          Discord:{" "}
          <a
            href={`https://discord.com/users/${contact.discordId}`}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            {contact.discordUsername}
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        </p>
      ) : (
        <p className="text-muted-foreground">
          No entró con Discord, así que no tenemos cómo mostrarte su contacto.
          Búscalo por su nombre de usuario.
        </p>
      )}
    </section>
  );
}

async function ScrimContent({ params }: { params: Params }) {
  const [scrim, session, canModerate] = await Promise.all([
    readScrim(params),
    getSession(),
    isAdmin(),
  ]);
  if (!scrim) notFound();

  const [teams, summaries, reviews] = await Promise.all([
    session?.profile ? getMyTeams(session.userId) : [],
    getTeamSummaries(
      [scrim.hostId, scrim.rivalId].flatMap((id) =>
        id === null ? [] : [{ id, server: scrim.server }],
      ),
    ),
    getScrimReviews(scrim.id),
  ]);
  const captained = teams.filter(({ canManage }) => canManage);
  const view = scrimView(
    scrim,
    captained.map(({ team }) => team.id),
    new Date(),
  );
  // El equipo propio en la scrim: el anfitrión o el rival.
  const myTeamId = view.role === "anfitrion" ? scrim.hostId : scrim.rivalId;
  const hasRated = reviews.some(({ teamId }) => teamId === myTeamId);

  return (
    <>
      <div className="grid gap-1">
        <h1 className="break-words text-3xl font-bold tracking-tight">{scrimTitle(scrim)}</h1>
        <p className="font-medium text-primary">{view.label}</p>
      </div>
      <DetailColumns
        side={
          <>
          <section aria-labelledby="detalles" className="grid gap-3">
            <h2 id="detalles" className="text-xl font-semibold">
              Detalles
            </h2>
            <DetailList>
              <Detail label="Anfitrión">
                <TeamLink team={scrim.host} />
                <TeamFacts summary={summaries.get(scrim.hostId)} />
              </Detail>
              {scrim.rival && scrim.rivalId !== null && (
                <Detail label="Rival">
                  <TeamLink team={scrim.rival} />
                  <TeamFacts summary={summaries.get(scrim.rivalId)} />
                </Detail>
              )}
              <Detail label="Horario">
                <LocalTimeRange start={scrim.startsAt} end={scrim.endsAt} />
              </Detail>
              <Detail label="Formato">{SCRIM_FORMATS[scrim.format]}</Detail>
              <Detail label={scrim.server ? "Servidor" : "Se busca en"}>
                {describeServers(scrim)}
              </Detail>
              <Detail label="Rango buscado">
                <RankRange min={scrim.minRank} max={scrim.maxRank} />
              </Detail>
            </DetailList>
          </section>
          </>
        }
      >
        <ScrimActions
          scrim={scrim}
          view={view}
          teamNames={new Map(captained.map(({ team }) => [team.id, team.nombre]))}
          isAdmin={canModerate}
        />
        {view.role && ["tomada", "confirmada", "jugada"].includes(scrim.state) && (
          <OpenChatButton
            action={openScrimChat}
            fields={{ scrim_id: scrim.id }}
            label="Chat con el rival"
          />
        )}
        {scrim.proposal && scrim.rival && (
          <section aria-labelledby="propuesta" className="grid gap-3">
            <h2 id="propuesta" className="text-xl font-semibold">
              Contrapropuesta de {scrim.rival.nombre}
            </h2>
            <DetailList>
              {scrim.proposal.startsAt && (
                <Detail label="Horario">
                  <LocalTimeRange
                    start={scrim.proposal.startsAt}
                    end={scrim.proposal.endsAt}
                  />
                </Detail>
              )}
              {!scrim.proposal.startsAt && scrim.proposal.endsAt && (
                <Detail label="Termina">
                  <LocalTimeRange start={scrim.startsAt} end={scrim.proposal.endsAt} />
                </Detail>
              )}
              {scrim.proposal.format && (
                <Detail label="Formato">{SCRIM_FORMATS[scrim.proposal.format]}</Detail>
              )}
            </DetailList>
            <p className="text-sm text-muted-foreground">
              Si el anfitrión confirma, la scrim queda así. Si la rechaza, vuelve a
              estar disponible como estaba.
            </p>
          </section>
        )}
        {view.showContact && view.role && (
          <Contact scrim={scrim} role={view.role} />
        )}
        {(reviews.length > 0 || (view.canRate && !hasRated)) && (
          <section aria-labelledby="calificaciones" className="grid gap-3">
            <h2 id="calificaciones" className="text-xl font-semibold">
              Calificaciones
            </h2>
            {reviews.length > 0 && (
              <ul className="divide-y rounded-xl border">
                {reviews.map(({ teamId, score, comment }) => {
                  const author = teamId === scrim.hostId ? scrim.host : scrim.rival;
                  return (
                    <li key={teamId} className="grid gap-1 p-4">
                      <p>
                        <span className="font-semibold">{author?.nombre}</span>{" "}
                        calificó con <span className="font-semibold">{score} de 10</span>
                      </p>
                      {comment && (
                        <p className="break-words text-muted-foreground">{comment}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {view.canRate && !hasRated && myTeamId !== null && (
              <ActionForm action={rateScrim} submitLabel="Enviar calificación">
                <input type="hidden" name="scrim_id" value={scrim.id} />
                <input type="hidden" name="equipo_id" value={myTeamId} />
                <InputField
                  name="puntaje"
                  label="Calificación al otro equipo (0 a 10)"
                  type="number"
                  min={0}
                  max={10}
                  step={1}
                  inputMode="numeric"
                />
                <div className="grid gap-2">
                  <Label htmlFor="comentario">Comentario (opcional)</Label>
                  <Textarea id="comentario" name="comentario" maxLength={500} rows={3} />
                </div>
                <p className="text-sm text-muted-foreground">
                  Es pública y se ve en el perfil del otro equipo. Solo se envía una
                  vez.
                </p>
              </ActionForm>
            )}
          </section>
        )}
      </DetailColumns>
    </>
  );
}

export default function ScrimPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <p>
          <Link href="/scrims" className="underline underline-offset-4">
            Volver a scrims
          </Link>
        </p>
        <Deferred fallback={<><DetailHeadingSkeleton /><DetailSkeleton details={7} /></>}>
          <ScrimContent params={params} />
        </Deferred>
      </main>
    </>
  );
}
