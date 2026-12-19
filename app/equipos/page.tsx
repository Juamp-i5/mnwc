import { RoleLabel } from "@/components/role-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { AnswerInvitation } from "@/components/invitation-actions";
import { SiteHeader } from "@/components/site-header";
import { WithdrawApplicationButton } from "@/components/transfers/apply-dialog";
import { TeamBadge } from "@/components/team-badge";
import { Button } from "@/components/ui/button";
import { logoUrl } from "@/lib/storage-url";
import { requireProfile } from "@/lib/auth/session";
import { contractTerms } from "@/lib/teams/contracts";
import { formatMembership } from "@/lib/teams/format";
import { describeTitles } from "@/lib/teams/positions";
import { getMyInvitations, getMyTeams } from "@/lib/teams/queries";
import { TRANSFER_ROLES } from "@/lib/transfers/options";
import { getMyApplications } from "@/lib/transfers/queries";
import { ListSectionSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Mis equipos" };

async function Teams() {
  const { userId } = await requireProfile();
  const [invitations, teams, applications] = await Promise.all([
    getMyInvitations(userId),
    getMyTeams(userId),
    getMyApplications(userId),
  ]);

  return (
    <>
      {invitations.length > 0 && (
        <section aria-labelledby="invitaciones" className="grid gap-3">
          <h2 id="invitaciones" className="text-xl font-semibold">
            Te invitaron a un equipo
          </h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {invitations.map(({ id, team, type, role, note, contract }) => (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary p-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <TeamBadge name={team.nombre} logoUrl={logoUrl(team.logo_ruta)} size={40} />
                  <div className="min-w-0">
                  <Link
                    href={`/equipos/${team.slug}`}
                    className="break-words font-medium underline-offset-4 hover:underline"
                  >
                    {team.nombre}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {formatMembership(type, role)}
                  </p>
                  {contract && (
                    <p className="text-sm">
                      Contrato {contractTerms(contract)}. Es informativo: puedes salir
                      cuando quieras, pero si sales antes queda en tu perfil.
                    </p>
                  )}
                  {note && <p className="mt-1 break-words text-sm">«{note}»</p>}
                  </div>
                </div>
                <AnswerInvitation id={id} team={team.nombre} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {applications.length > 0 && (
        <section aria-labelledby="postulaciones" className="grid gap-3">
          <h2 id="postulaciones" className="text-xl font-semibold">
            Tus postulaciones
          </h2>
          <ul className="divide-y rounded-xl border">
            {applications.map(({ id, team, role }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <p>
                  <Link
                    href={`/equipos/${team.slug}`}
                    className="break-words font-medium underline-offset-4 hover:underline"
                  >
                    {team.name}
                  </Link>{" "}
                  <span className="text-sm text-muted-foreground">
                    · <RoleLabel role={role}>{TRANSFER_ROLES[role]}</RoleLabel> · esperando
                    respuesta
                  </span>
                </p>
                <WithdrawApplicationButton
                  applicationId={id}
                  label={`Retirar mi postulación a ${team.name}`}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="equipos" className="grid gap-3">
        <h2 id="equipos" className="text-xl font-semibold">
          Equipos
        </h2>
        {teams.length === 0 && (
          <p className="text-muted-foreground">Todavía no tienes equipos.</p>
        )}
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {teams.map(({ team, type, role, position, isCaptain }) => (
            <li
              key={team.slug}
              className="relative flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors focus-within:ring-2 focus-within:ring-ring hover:border-foreground/40 hover:bg-accent/40"
            >
              <TeamBadge name={team.nombre} logoUrl={logoUrl(team.logo_ruta)} size={48} />
              <div className="min-w-0">
                {/* El enlace cubre toda la tarjeta. */}
                <Link
                  href={`/equipos/${team.slug}`}
                  className="break-words font-medium outline-none after:absolute after:inset-0 after:rounded-xl"
                >
                  {team.nombre}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {[formatMembership(type, role), describeTitles({ position, isCaptain })]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default function TeamsPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight">Mis equipos</h1>
          <Button asChild>
            <Link href="/equipos/crear">Crear equipo</Link>
          </Button>
        </div>
        <Deferred fallback={<ListSectionSkeleton media count={3} />}>
          <Teams />
        </Deferred>
      </main>
    </>
  );
}
