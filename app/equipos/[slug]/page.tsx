import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { invitePlayer, updateTeamDetails } from "@/app/equipos/actions";
import { dissolveTeam, leaveTeam } from "@/app/equipos/admin-actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CancelInvitation } from "@/components/invitation-actions";
import { LogoForm } from "@/components/logo-form";
import { MemberTools } from "@/components/member-tools";
import { MembershipFields } from "@/components/membership-fields";
import { SiteHeader } from "@/components/site-header";
import { SocialLinkFields, SocialLinkList } from "@/components/social-links";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getSession } from "@/lib/auth/session";
import { TEAM_FOCUS } from "@/lib/teams/details";
import { formatMembership } from "@/lib/teams/format";
import { describeTitles } from "@/lib/teams/positions";
import { getSentInvitations, getTeam } from "@/lib/teams/queries";
import { MEMBER_TYPES } from "@/lib/teams/schemas";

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
    description: `Roster de ${team.name}, equipo de la región ${team.region}.`,
    robots: team.isDissolved ? { index: false } : undefined,
  };
}

const TYPE_ORDER = Object.keys(MEMBER_TYPES);

async function TeamContent({ params }: { params: Params }) {
  const [team, session] = await Promise.all([
    params.then(({ slug }) => getTeam(slug)),
    getSession(),
  ]);
  if (!team) notFound();

  const members = team.members.toSorted(
    (a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type),
  );
  const me = members.find(({ userId }) => userId === session?.userId);

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        {team.logoUrl && (
          // Sin optimizar: viene de Storage, ya limitado a 1 MB.
          <Image
            src={team.logoUrl}
            alt={`Logo de ${team.name}`}
            width={96}
            height={96}
            unoptimized
            className="size-24 rounded-xl border object-contain"
          />
        )}
        <div className="grid min-w-0 gap-1">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 break-words text-3xl font-bold">
            {team.tag && (
              // El tag, como placa pintada junto al nombre.
              <span className="rounded-sm bg-feria-bermellon px-2 py-0.5 font-display text-xl font-normal text-feria-lona">
                <span className="sr-only">Tag </span>
                {team.tag}
              </span>
            )}
            {team.name}
          </h1>
          <p className="text-muted-foreground">
            {team.isDissolved
              ? "Equipo disuelto"
              : `Región ${team.region} · ${TEAM_FOCUS[team.focus]}`}
          </p>
        </div>
      </div>
      {!team.isDissolved && <SocialLinkList links={team.links} />}
      {!team.isDissolved && (
        <section aria-labelledby="roster" className="grid gap-3">
          <h2 id="roster" className="text-xl font-semibold">
            Roster
          </h2>
          <ul className="divide-y rounded-xl border">
            {members.map((member) => (
              <li
                key={member.userId}
                className="flex flex-wrap justify-between gap-x-4 gap-y-2 p-4"
              >
                <span className="break-all font-medium">
                  <Link
                    href={`/jugadores/${member.username}`}
                    className="underline decoration-feria-bermellon decoration-2 hover:decoration-current"
                  >
                    {member.username}
                  </Link>
                  {describeTitles(member) && ` · ${describeTitles(member)}`}
                </span>
                <span className="text-sm text-muted-foreground">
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
      {me?.canManage && <ManagerTools team={team} isOwner={me.isOwner} />}
    </>
  );
}

/** Para el propietario y los managers; la base lo vuelve a comprobar. */
async function ManagerTools({ team, isOwner }: { team: Team; isOwner: boolean }) {
  const invitations = await getSentInvitations(team.id);

  return (
    <>
      <section aria-labelledby="invitar" className="grid gap-4">
        <h2 id="invitar" className="text-xl font-semibold">
          Invitar a un jugador
        </h2>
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
      </section>
      <section aria-labelledby="datos" className="grid gap-4">
        <h2 id="datos" className="text-xl font-semibold">
          Datos del equipo
        </h2>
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
      </section>
      <section aria-labelledby="ajustes" className="grid gap-4">
        <h2 id="ajustes" className="text-xl font-semibold">
          Ajustes del equipo
        </h2>
        <LogoForm teamId={team.id} hasLogo={Boolean(team.logoUrl)} />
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
      </section>
    </>
  );
}

export default function TeamPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-2xl gap-8 px-5 py-12">
        <Suspense fallback={<p>Cargando…</p>}>
          <TeamContent params={params} />
        </Suspense>
      </main>
    </>
  );
}
