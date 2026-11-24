import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { invitePlayer } from "@/app/equipos/actions";
import { CancelInvitation } from "@/components/invitation-actions";
import { MembershipFields } from "@/components/membership-fields";
import { SiteHeader } from "@/components/site-header";
import { TeamForm } from "@/components/team-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSession } from "@/lib/auth/session";
import { formatMembership } from "@/lib/teams/format";
import { getSentInvitations, getTeam } from "@/lib/teams/queries";
import { MEMBER_TYPES } from "@/lib/teams/schemas";

type Params = Promise<{ slug: string }>;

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

async function Team({ params }: { params: Params }) {
  const team = await getTeam((await params).slug);
  if (!team) notFound();

  const members = team.members.toSorted(
    (a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type),
  );

  return (
    <>
      <div>
        <h1 className="break-words text-3xl font-bold">{team.name}</h1>
        <p className="text-muted-foreground">
          {team.isDissolved ? "Equipo disuelto" : `Región ${team.region}`}
        </p>
      </div>
      {!team.isDissolved && (
        <section aria-labelledby="roster" className="grid gap-3">
          <h2 id="roster" className="text-xl font-semibold">
            Roster
          </h2>
          <ul className="divide-y rounded-xl border">
            {members.map(({ userId, username, type, role, isCaptain }) => (
              <li
                key={userId}
                className="flex flex-wrap justify-between gap-x-4 p-4"
              >
                <span className="break-all font-medium">
                  {username}
                  {isCaptain && " · Capitán"}
                </span>
                <span className="text-sm text-muted-foreground">
                  {formatMembership(type, role)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Suspense>
        <CaptainTools params={params} />
      </Suspense>
    </>
  );
}

/** La base vuelve a comprobar la capitanía en cada operación. */
async function CaptainTools({ params }: { params: Params }) {
  const [team, session] = await Promise.all([
    params.then(({ slug }) => getTeam(slug)),
    getSession(),
  ]);
  const isCaptain = team?.members.some(
    (member) => member.isCaptain && member.userId === session?.userId,
  );
  if (!team || !isCaptain) return null;

  const invitations = await getSentInvitations(team.id);

  return (
    <section aria-labelledby="invitar" className="grid gap-4">
      <h2 id="invitar" className="text-xl font-semibold">
        Invitar a un jugador
      </h2>
      <TeamForm action={invitePlayer} submitLabel="Enviar invitación">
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
      </TeamForm>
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
  );
}

export default function TeamPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-2xl gap-8 px-5 py-12">
        <Suspense fallback={<p>Cargando…</p>}>
          <Team params={params} />
        </Suspense>
      </main>
    </>
  );
}
