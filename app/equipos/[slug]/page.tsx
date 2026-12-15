import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { leaveTeam } from "@/app/equipos/admin-actions";
import { openTeamChat } from "@/app/mensajes/actions";
import { hideReviewComment } from "@/app/scrims/actions";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LocalDate } from "@/components/local-time";
import { DotSeparator } from "@/components/dot-separator";
import { Flag } from "@/components/flag";
import { OpenChatButton } from "@/components/messages/open-chat-button";
import { RoleIcon } from "@/components/role-icon";
import { SiteHeader } from "@/components/site-header";
import { TeamBadge } from "@/components/team-badge";
import { SocialLinkList } from "@/components/social-links";
import { Button } from "@/components/ui/button";
import { getSession, isAdmin } from "@/lib/auth/session";
import { getTeamReviews } from "@/lib/scrims/queries";
import { accountCoverage } from "@/lib/teams/coverage";
import { getTeamSummaries, type TeamSummary } from "@/lib/teams/summary";
import { TEAM_FOCUS } from "@/lib/teams/details";
import { STARTERS } from "@/lib/tournaments/registration";
import { describeTitles } from "@/lib/teams/positions";
import { getTeam } from "@/lib/teams/queries";
import { GAME_ROLES, ROSTER_TYPES } from "@/lib/teams/schemas";
import { cn } from "@/lib/utils";
import { siteToday } from "@/lib/dates";
import { contractStatus } from "@/lib/teams/contracts";
import { RankLabel } from "@/components/rank-label";
import { BannerSkeleton, HeadingBone, TableSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ vista?: string | string[] }>;
type Team = NonNullable<Awaited<ReturnType<typeof getTeam>>>;

// Las pestañas del equipo; el roster es la de entrada.
type View = "roster" | "reputacion";
const VIEWS: { value: View; label: string; query: string }[] = [
  { value: "roster", label: "Roster", query: "" },
  { value: "reputacion", label: "Reputación", query: "?vista=reputacion" },
];

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const team = await getTeam((await params).slug);
  if (!team) return { title: "Equipo no encontrado" };
  return {
    title: team.name,
    description: `Roster de ${team.name}, equipo de ${team.servers.join(", ")}.`,
    robots: team.isDissolved ? { index: false } : undefined,
  };
}

// Los que entraron por enlace y nadie ha asignado, al final.
const TYPE_ORDER = Object.keys(ROSTER_TYPES);

async function TeamContent({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const [{ slug }, { vista }] = await Promise.all([params, searchParams]);
  const [team, session] = await Promise.all([getTeam(slug), getSession()]);
  if (!team) notFound();

  const members = team.members.toSorted(
    (a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type),
  );
  const me = members.find(({ userId }) => userId === session?.userId);
  const unassigned = members.filter(({ type }) => type === "sin_asignar").length;
  const summary = (await getTeamSummaries([{ id: team.id }])).get(team.id);
  const view: View = vista === "reputacion" ? "reputacion" : "roster";
  const today = siteToday();

  return (
    <>
      <section aria-labelledby="nombre-equipo" className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-5 p-6 sm:p-7">
          {team.logoUrl ? (
            // Sin optimizar: viene de Storage, ya limitado a 1 MB.
            <Image
              src={team.logoUrl}
              alt={`Logo de ${team.name}`}
              width={96}
              height={96}
              unoptimized
              className="size-24 object-contain"
            />
          ) : (
            <TeamBadge name={team.name} size={96} />
          )}
          <div className="grid min-w-0 flex-[1_1_22rem] gap-2">
            <h1
              id="nombre-equipo"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 break-words text-3xl font-bold tracking-tight"
            >
              {team.tag && (
                // El tag, como placa pintada junto al nombre.
                <span className="rounded-md bg-primary/15 px-2 py-0.5 text-base font-semibold text-primary">
                  <span className="sr-only">Tag </span>
                  {team.tag}
                </span>
              )}
              {team.name}
            </h1>
            <p className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
              {team.isDissolved ? (
                "Equipo disuelto"
              ) : (
                <>
                  {team.servers.join(" / ")}
                  <DotSeparator />
                  {TEAM_FOCUS[team.focus]}
                </>
              )}
            </p>
            {!team.isDissolved && <SocialLinkList links={team.links} />}
          </div>
          <div className="grid justify-items-start gap-3 sm:justify-items-end sm:text-right">
            {summary?.rating != null && (
              <p className="grid">
                <span className="text-xs font-medium text-muted-foreground">
                  Reputación en scrims
                </span>
                <span className="text-2xl font-bold tabular-nums">
                  {summary.rating.toFixed(1)}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    de 10 · {summary.reviews} {summary.reviews === 1 ? "reseña" : "reseñas"}
                  </span>
                </span>
              </p>
            )}
            {me && !team.isDissolved && (
              <div className="flex flex-wrap gap-2 sm:justify-end">
                {me.canManage && (
                  <Button asChild>
                    <Link href={`/equipos/${slug}/editar`}>Editar equipo</Link>
                  </Button>
                )}
                <Button asChild variant="outline">
                  <Link href={`/equipos/${slug}/calendario`}>Calendario del equipo</Link>
                </Button>
                <OpenChatButton
                  action={openTeamChat}
                  fields={{ equipo_id: team.id }}
                  label="Chat del equipo"
                />
              </div>
            )}
          </div>
        </div>
        {!team.isDissolved && (
          <nav aria-label="Secciones del equipo" className="flex gap-1 border-t px-4 text-sm font-medium">
            {VIEWS.map(({ value, label, query }) => (
              <Link
                key={value}
                href={`/equipos/${slug}${query}`}
                aria-current={view === value ? "page" : undefined}
                className={cn(
                  "-mb-px flex min-h-11 items-center border-b-2 px-3 transition-colors",
                  view === value
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </section>

      {!team.isDissolved && view === "roster" && (
        <section aria-labelledby="roster" className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="roster" className="text-xl font-semibold">
              Roster
            </h2>
            <Coverage team={team} />
          </div>
          {me?.canManage && unassigned > 0 && (
            <p className="text-sm text-muted-foreground">
              {unassigned === 1
                ? "1 miembro entró por el enlace y está sin asignar."
                : `${unassigned} miembros entraron por el enlace y están sin asignar.`}{" "}
              Dales tipo y rol en Editar equipo → Miembros; mientras, no cuentan
              como titulares ni suplentes.
            </p>
          )}
          {/* En el celular, una tarjeta por miembro: la tabla no cabe. */}
          <RosterCards members={members} today={today} />
          <div className="hidden overflow-x-auto rounded-xl border bg-card sm:block">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="px-4 py-3 font-medium">Jugador</th>
                  <th scope="col" className="px-4 py-3 font-medium">Rol</th>
                  <th scope="col" className="px-4 py-3 font-medium">Lugar</th>
                  <th scope="col" className="px-4 py-3 font-medium">Rango SoloQ</th>
                  <th scope="col" className="px-4 py-3 font-medium">Contrato</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {members.map((member) => (
                  <tr key={member.userId}>
                    <th scope="row" className="px-4 py-3 text-left font-normal">
                      <MemberName member={member} />
                    </th>
                    <td className="px-4 py-3">
                      <MemberRole member={member} />
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3",
                        member.type !== "titular" && "text-muted-foreground",
                      )}
                    >
                      {ROSTER_TYPES[member.type]}
                    </td>
                    <td className="px-4 py-3">
                      <MemberRank member={member} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {member.contract ? contractStatus(member.contract, today) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {me && !me.isOwner && (
            <div>
              <ConfirmDialog
                action={leaveTeam}
                fields={{ equipo_id: team.id }}
                label="Salir del equipo"
                title="¿Salir del equipo?"
                description={`Dejarás ${team.name}. Para volver, el propietario o un manager tendrán que invitarte.`}
                confirmLabel="Salir del equipo"
              />
            </div>
          )}
        </section>
      )}
      {(team.isDissolved || view === "reputacion") && (
        <Reviews teamId={team.id} summary={summary} />
      )}
    </>
  );
}

type Member = Team["members"][number];

function MemberName({ member }: { member: Member }) {
  const titles = describeTitles(member);
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar url={member.avatarUrl} username={member.username} size={28} className="size-7 text-xs" />
      {member.nationality && <Flag code={member.nationality} labelled height={12} />}
      <Link
        href={`/jugadores/${member.username}`}
        className="break-all font-semibold underline-offset-4 hover:underline"
      >
        {member.username}
      </Link>
      {titles && <span className="text-xs text-muted-foreground">{titles}</span>}
    </span>
  );
}

function MemberRole({ member }: { member: Member }) {
  if (!member.role) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex items-center gap-2">
      <RoleIcon role={member.role} className="size-4 text-muted-foreground" />
      {GAME_ROLES[member.role]}
    </span>
  );
}

function MemberRank({ member }: { member: Member }) {
  if (!member.rank) return <span className="text-muted-foreground">Sin rango</span>;
  return <RankLabel rank={member.rank} />;
}

/** El roster en el celular: el jugador arriba; rol, lugar, rango y contrato debajo. */
function RosterCards({ members, today }: { members: Member[]; today: string }) {
  return (
    <ul aria-label="Miembros del roster" className="grid gap-2 sm:hidden">
      {members.map((member) => (
        <li key={member.userId} className="grid gap-3 rounded-xl border bg-card p-4 text-sm">
          <MemberName member={member} />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            <div className="grid gap-0.5">
              <dt className="text-xs text-muted-foreground">Rol</dt>
              <dd>
                <MemberRole member={member} />
              </dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-xs text-muted-foreground">Lugar</dt>
              <dd className={cn(member.type !== "titular" && "text-muted-foreground")}>
                {ROSTER_TYPES[member.type]}
              </dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-xs text-muted-foreground">Rango SoloQ</dt>
              <dd>
                <MemberRank member={member} />
              </dd>
            </div>
            {member.contract && (
              <div className="grid gap-0.5">
                <dt className="text-xs text-muted-foreground">Contrato</dt>
                <dd className="text-muted-foreground">{contractStatus(member.contract, today)}</dd>
              </div>
            )}
          </dl>
        </li>
      ))}
    </ul>
  );
}

/** Su reputación: la calificación de scrims y las reseñas que recibió. */
async function Reviews({
  teamId,
  summary,
}: {
  teamId: number;
  summary: TeamSummary | undefined;
}) {
  const [reviews, admin] = await Promise.all([getTeamReviews(teamId), isAdmin()]);
  return (
    <section aria-labelledby="calificacion" className="grid gap-3">
      <h2 id="calificacion" className="text-xl font-semibold">
        Reputación
      </h2>
      <p className="text-muted-foreground">
        {summary?.rating != null
          ? `${summary.rating.toFixed(1)} de 10, de ${summary.reviews} ${summary.reviews === 1 ? "reseña" : "reseñas"}.`
          : "Todavía no lo califica ningún equipo."}
        {summary?.averageRank && (
          <>
            {" "}
            Rango promedio: <RankLabel rank={summary.averageRank.name} />.
          </>
        )}
      </p>
      {reviews.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {reviews.map(({ id, score, comment, commentHidden, createdAt, author }) => (
            <li key={id} className="grid gap-1 p-4">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span>
                  <Link
                    href={`/equipos/${author.slug}`}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {author.nombre}
                  </Link>{" "}
                  · <span className="font-semibold">{score} de 10</span>
                </span>
                <span className="text-sm text-muted-foreground">
                  <LocalDate iso={createdAt} />
                </span>
              </p>
              {comment && <p className="break-words text-muted-foreground">{comment}</p>}
              {commentHidden && (
                <p className="text-sm italic text-muted-foreground">Un admin ocultó el comentario.</p>
              )}
              {admin && comment && (
                <div>
                  <ConfirmDialog
                    action={hideReviewComment}
                    fields={{ resena_id: id }}
                    label="Ocultar comentario"
                    ariaLabel={`Ocultar el comentario de ${author.nombre}`}
                    title="¿Ocultar el comentario?"
                    description="Deja de verse; el puntaje se queda. El original queda en la auditoría con el motivo."
                    confirmLabel="Ocultar"
                  >
                    <div className="grid gap-2">
                      <Label htmlFor={`motivo_resena_${id}`}>Motivo</Label>
                      <Textarea id={`motivo_resena_${id}`} name="motivo" required maxLength={500} rows={3} />
                    </div>
                  </ConfirmDialog>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Por servidor del equipo: cuántos titulares tienen cuenta de Riot ahí. */
function Coverage({ team }: { team: Team }) {
  const rows = accountCoverage(team.members, team.servers);
  return (
    <ul aria-label="Cuentas por servidor" className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
      {rows.map(({ server, starters, isReady }) => (
        <li key={server}>
          <span className="font-medium text-foreground">{server}:</span> {starters} de{" "}
          {STARTERS} titulares con cuenta
          {!isReady && ` · faltan ${STARTERS - starters}`}
        </li>
      ))}
    </ul>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function TeamSkeleton() {
  return (
    <>
      <BannerSkeleton />
      <div className="grid gap-3">
        <HeadingBone />
        <TableSkeleton columns={5} rows={5} media />
      </div>
    </>
  );
}

export default function TeamPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <Deferred fallback={<TeamSkeleton />}>
          <TeamContent params={params} searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
