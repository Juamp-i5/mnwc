import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  createInviteLink,
  disableInviteLink,
  invitePlayer,
  updateTeamDetails,
} from "@/app/equipos/actions";
import { dissolveTeam, leaveTeam, updateLogo } from "@/app/equipos/admin-actions";
import { openTeamChat } from "@/app/mensajes/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CancelInvitation } from "@/components/invitation-actions";
import { ImageUploadForm } from "@/components/image-upload-form";
import { InviteLink } from "@/components/invite-link";
import { MemberTools } from "@/components/member-tools";
import { MembershipFields } from "@/components/membership-fields";
import { LocalDate } from "@/components/local-time";
import { DetailColumns } from "@/components/detail-columns";
import { OpenChatButton } from "@/components/messages/open-chat-button";
import { RoleIcon } from "@/components/role-icon";
import { FormSection } from "@/components/form-section";
import { SiteHeader } from "@/components/site-header";
import { MultiSelect } from "@/components/multi-select";
import { TeamBadge } from "@/components/team-badge";
import { SocialLinkFields, SocialLinkList } from "@/components/social-links";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getSession } from "@/lib/auth/session";
import { getServers } from "@/lib/servers";
import { getTeamReviews } from "@/lib/scrims/queries";
import { accountCoverage } from "@/lib/teams/coverage";
import { LOGO_BUCKET, LOGO_MAX_BYTES } from "@/lib/teams/logo";
import { getTeamSummaries } from "@/lib/teams/summary";
import { getTeamAd } from "@/lib/transfers/queries";
import { TEAM_FOCUS } from "@/lib/teams/details";
import { STARTERS } from "@/lib/tournaments/registration";
import { formatMembership } from "@/lib/teams/format";
import { describeTitles } from "@/lib/teams/positions";
import { getInviteCode, getSentInvitations, getTeam } from "@/lib/teams/queries";
import { ROSTER_TYPES } from "@/lib/teams/schemas";
import { RankLabel } from "@/components/rank-label";

type Params = Promise<{ slug: string }>;
type Team = NonNullable<Awaited<ReturnType<typeof getTeam>>>;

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

async function TeamContent({ params }: { params: Params }) {
  const { slug } = await params;
  const [team, session] = await Promise.all([getTeam(slug), getSession()]);
  if (!team) notFound();

  const members = team.members.toSorted(
    (a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type),
  );
  const me = members.find(({ userId }) => userId === session?.userId);
  const unassigned = members.filter(({ type }) => type === "sin_asignar").length;

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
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
        <div className="grid min-w-0 gap-1">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 break-words text-3xl font-bold tracking-tight">
            {team.tag && (
              // El tag, como placa pintada junto al nombre.
              <span className="rounded-md bg-primary/15 px-2 py-0.5 text-base font-semibold text-primary">
                <span className="sr-only">Tag </span>
                {team.tag}
              </span>
            )}
            {team.name}
          </h1>
          <p className="max-w-[75ch] text-muted-foreground">
            {team.isDissolved
              ? "Equipo disuelto"
              : `${team.servers.length === 1 ? "Servidor" : "Servidores"} ${team.servers.join(", ")} · ${TEAM_FOCUS[team.focus]}`}
          </p>
        </div>
      </div>
      {!team.isDissolved && (
        <div className="flex flex-wrap items-center gap-3">
          <SocialLinkList links={team.links} />
          {me && (
            <>
              <Button asChild variant="outline">
                <Link href={`/equipos/${slug}/calendario`}>Calendario del equipo</Link>
              </Button>
              <OpenChatButton
                action={openTeamChat}
                fields={{ equipo_id: team.id }}
                label="Chat del equipo"
              />
            </>
          )}
        </div>
      )}
      <DetailColumns
        side={
          <>
          {!team.isDissolved && <Coverage team={team} />}
          <Reviews teamId={team.id} />
          </>
        }
      >
        {!team.isDissolved && (
          <section aria-labelledby="roster" className="grid gap-3">
            <h2 id="roster" className="text-xl font-semibold">
              Roster
            </h2>
            {me?.canManage && unassigned > 0 && (
              <p className="text-sm text-muted-foreground">
                {unassigned === 1
                  ? "1 miembro entró por el enlace y está sin asignar."
                  : `${unassigned} miembros entraron por el enlace y están sin asignar.`}{" "}
                Dales tipo y rol en «Administrar a…»; mientras, no cuentan como
                titulares ni suplentes.
              </p>
            )}
            <ul className="divide-y rounded-xl border">
              {members.map((member) => (
                <li
                  key={member.userId}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-2 p-4"
                >
                  <span className="flex min-w-0 items-center gap-3 break-all font-medium">
                    <Avatar
                      url={member.avatarUrl}
                      username={member.username}
                      size={36}
                      className="size-9 text-sm"
                    />
                    <span>
                      <Link
                        href={`/jugadores/${member.username}`}
                        className="underline decoration-primary decoration-2 hover:decoration-current"
                      >
                        {member.username}
                      </Link>
                      {describeTitles(member) && ` · ${describeTitles(member)}`}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    {member.role && <RoleIcon role={member.role} className="size-4" />}
                    {formatMembership(member.type, member.role)}
                  </span>
                  {/* Al propietario solo lo administra él mismo. */}
                  {me?.canManage && (!member.isOwner || me.isOwner) && (
                    <MemberTools
                      teamId={team.id}
                      viewerIsOwner={me.isOwner}
                      {...member}
                    />
                  )}
                </li>
              ))}
            </ul>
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
      </DetailColumns>
      {me?.canManage && (
        <section aria-labelledby="administrar" className="grid gap-2 border-t pt-8">
          <h2 id="administrar" className="text-xl font-semibold">
            Administrar equipo
          </h2>
          <div className="grid">
            <ManagerTools team={team} isOwner={me.isOwner} />
          </div>
        </section>
      )}
    </>
  );
}

/** Su calificación de scrims y las reseñas que recibió. */
async function Reviews({ teamId }: { teamId: number }) {
  const [summaries, reviews] = await Promise.all([
    getTeamSummaries([{ id: teamId }]),
    getTeamReviews(teamId),
  ]);
  const summary = summaries.get(teamId);
  return (
    <section aria-labelledby="calificacion" className="grid gap-3">
      <h2 id="calificacion" className="text-xl font-semibold">
        Calificación en scrims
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
          {reviews.map(({ id, score, comment, createdAt, author }) => (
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
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Por servidor del equipo: si tiene 5 titulares con cuenta de Riot ahí. */
function Coverage({ team }: { team: Team }) {
  const rows = accountCoverage(team.members, team.servers);
  return (
    <section aria-labelledby="cuentas" className="grid gap-3">
      <h2 id="cuentas" className="text-xl font-semibold">
        Cuentas por servidor
      </h2>
      <ul className="divide-y rounded-xl border">
        {rows.map(({ server, starters, substitutes, isReady }) => (
          <li
            key={server}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4"
          >
            <span className="font-semibold">{server}</span>
            <span className="text-sm text-muted-foreground">
              {starters} de {STARTERS} titulares y {substitutes}{" "}
              {substitutes === 1 ? "suplente" : "suplentes"} con cuenta
            </span>
            <span
              className={
                isReady
                  ? "w-full text-sm font-semibold"
                  : "w-full text-sm text-muted-foreground"
              }
            >
              {isReady
                ? "Puede inscribirse a torneos de este servidor."
                : `Faltan ${STARTERS - starters} titulares con cuenta en ${server}.`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Para el propietario y los managers; la base lo vuelve a comprobar. */
async function ManagerTools({ team, isOwner }: { team: Team; isOwner: boolean }) {
  const [invitations, servers, ad, inviteCode] = await Promise.all([
    getSentInvitations(team.id),
    getServers(),
    getTeamAd(team.id),
    getInviteCode(team.id),
  ]);
  const teamField = { equipo_id: team.id };

  return (
    <>
      <FormSection
        id="invitar"
        title="Invitar a un jugador"
        description="Le llega una invitación que acepta o rechaza desde Mis equipos."
      >
        <ActionForm action={invitePlayer} submitLabel="Enviar invitación">
          <input type="hidden" name="equipo_id" value={team.id} />
          <div className="grid gap-2">
            <Label htmlFor="nombre_usuario">Nombre de usuario exacto</Label>
            <Input
              id="nombre_usuario"
              name="nombre_usuario"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              minLength={3}
              maxLength={30}
            />
          </div>
          <MembershipFields />
        </ActionForm>
        {invitations.length > 0 && (
          <>
            <h3 className="font-semibold">Invitaciones pendientes</h3>
            <ul className="divide-y rounded-xl border">
              {invitations.map(({ id, username, type, role }) => (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <p className="break-all font-medium">{username}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatMembership(type, role)}
                    </p>
                  </div>
                  <CancelInvitation id={id} username={username} />
                </li>
              ))}
            </ul>
          </>
        )}
      </FormSection>
      <FormSection
        id="invitar-enlace"
        title="Invitar con enlace"
        description="Compártelo donde quieras: sirve para todos los que lo abran. Entran «Sin asignar» y tú o un manager les dan tipo y rol."
      >
        {inviteCode ? (
          <>
            <InviteLink path={`/invitacion/${inviteCode}`} />
            <div className="flex flex-wrap gap-2">
              <ConfirmDialog
                action={createInviteLink}
                fields={teamField}
                label="Crear enlace nuevo"
                title="¿Crear un enlace nuevo?"
                description="El enlace de ahora dejará de servir. Quienes ya entraron se quedan en el equipo."
                confirmLabel="Crear enlace nuevo"
              />
              <ConfirmDialog
                action={disableInviteLink}
                fields={teamField}
                label="Desactivar enlace"
                title="¿Desactivar el enlace?"
                description="Nadie más podrá entrar con él. Quienes ya entraron se quedan en el equipo."
                confirmLabel="Desactivar enlace"
              />
            </div>
          </>
        ) : (
          <ActionForm action={createInviteLink} submitLabel="Crear enlace">
            <input type="hidden" name="equipo_id" value={team.id} />
            <p className="text-sm text-muted-foreground">
              Tu equipo no tiene un enlace activo.
            </p>
          </ActionForm>
        )}
      </FormSection>
      <FormSection
        id="busco-jugadores"
        title="Busco jugadores"
        description="El anuncio del equipo se publica en Fichajes."
      >
        <p className="text-sm text-muted-foreground">
          {ad
            ? "Tu equipo tiene un anuncio publicado en Fichajes."
            : "Tu equipo no tiene un anuncio en Fichajes."}
        </p>
        <div>
          <Button asChild variant="outline">
            <Link href="/fichajes/anuncio">
              {ad ? "Cambiar el anuncio en Fichajes" : "Crear anuncio en Fichajes"}
            </Link>
          </Button>
        </div>
      </FormSection>
      <FormSection
        id="datos"
        title="Datos del equipo"
        description="El tag, los servidores, el enfoque y las redes se ven en la página del equipo."
      >
        <ActionForm action={updateTeamDetails} submitLabel="Guardar datos">
          <input type="hidden" name="equipo_id" value={team.id} />
          <div className="grid gap-2">
            <Label htmlFor="tag">Tag</Label>
            <Input
              id="tag"
              name="tag"
              defaultValue={team.tag ?? ""}
              aria-describedby="tag-ayuda"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={4}
              className="w-28 uppercase"
            />
            <p id="tag-ayuda" className="text-sm text-muted-foreground">
              De 2 a 4 letras o números. Vacío, el equipo no lleva tag.
            </p>
          </div>
          <MultiSelect
            name="servidores"
            legend="Servidores"
            hint="Donde juega el equipo: al menos uno. Las scrims se juegan entre equipos del mismo servidor; los torneos, por ahora, solo en LAN."
            options={servers.map(({ code, name }) => [code, `${code} · ${name}`])}
            selected={team.servers}
          />
          <div className="grid gap-2">
            <Label htmlFor="enfoque">Enfoque</Label>
            <Select id="enfoque" name="enfoque" defaultValue={team.focus}>
              {Object.entries(TEAM_FOCUS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <SocialLinkFields values={team.links} />
        </ActionForm>
      </FormSection>
      <FormSection
        id="ajustes"
        title="Ajustes del equipo"
        description="El logo es público. Solo el propietario disuelve el equipo."
      >
        <ImageUploadForm
          action={updateLogo}
          bucket={LOGO_BUCKET}
          folder={team.id}
          pathField="logo_ruta"
          fields={{ equipo_id: team.id }}
          maxBytes={LOGO_MAX_BYTES}
          id="logo"
          label="Logo"
          help="PNG, JPEG o WebP de hasta 1 MB. Es público."
          noun="logo"
          hasImage={Boolean(team.logoUrl)}
        />
        {/* Solo el propietario disuelve. */}
        {isOwner && (
          <div>
            <ConfirmDialog
              action={dissolveTeam}
              fields={{ equipo_id: team.id }}
              label="Disolver equipo"
              title="¿Disolver el equipo?"
              description={`No se puede deshacer. Todos saldrán de ${team.name} y se cancelarán las invitaciones.`}
              confirmLabel="Disolver"
            >
              <div className="grid gap-2">
                <Label htmlFor="confirmacion">
                  Escribe el nombre del equipo para confirmar
                </Label>
                <Input
                  id="confirmacion"
                  name="confirmacion"
                  autoComplete="off"
                  required
                />
              </div>
            </ConfirmDialog>
          </div>
        )}
      </FormSection>
    </>
  );
}

export default function TeamPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <Suspense fallback={<p>Cargando…</p>}>
          <TeamContent params={params} />
        </Suspense>
      </main>
    </>
  );
}
