import type { Metadata } from "next";
import { Cake } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { removeProfilePhoto } from "@/app/jugadores/actions";
import { openDirect } from "@/app/mensajes/actions";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { DetailColumns } from "@/components/detail-columns";
import { DotSeparator } from "@/components/dot-separator";
import { Flag } from "@/components/flag";
import { OpenChatButton } from "@/components/messages/open-chat-button";
import { RoleIcon } from "@/components/role-icon";
import { SiteHeader } from "@/components/site-header";
import { TeamBadge } from "@/components/team-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getSession, isAdmin } from "@/lib/auth/session";
import { isRiotEnabled } from "@/lib/riot/server";
import { SocialLinkList } from "@/components/social-links";
import { describePlacement } from "@/lib/profile/achievements";
import { ageOn, mainRole, mainTeam, shortList } from "@/lib/profile/banner";
import { formatDay, siteToday } from "@/lib/dates";
import { contractStatus, contractTerms } from "@/lib/teams/contracts";
import { toLocalDateTime } from "@/lib/tournaments/dates";
import { countryName, languageName } from "@/lib/profile/details";
import { getPublicProfile } from "@/lib/profile/queries";
import { AVAILABILITY, TRANSFER_ROLES } from "@/lib/transfers/options";
import { RankLabel } from "@/components/rank-label";
import {
  BannerSkeleton,
  HeadingBone,
  RowListSkeleton,
} from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

type Params = Promise<{ usuario: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const profile = await getPublicProfile((await params).usuario);
  if (!profile) return { title: "Jugador no encontrado" };
  return {
    title: profile.username,
    description: `Equipos y podios de ${profile.username} en Mythical Northwest Carnaval.`,
  };
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid content-start gap-3">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Un dato del banner en un solo renglón: hasta dos valores y «+N». La lista
 * completa va en el título y para los lectores de pantalla.
 */
function ProfileDetail({ label, items }: { label: string; items: string[] }) {
  const { shown, more, full } = shortList(items);
  return (
    <div className="grid min-w-0 max-w-full gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium" title={more > 0 ? full : undefined}>
        {items.length === 0 ? (
          <span className="font-normal text-muted-foreground">Sin indicar</span>
        ) : (
          <>
            <span aria-hidden={more > 0 || undefined}>
              {shown}
              {more > 0 && (
                <span className="text-muted-foreground"> +{more}</span>
              )}
            </span>
            {more > 0 && <span className="sr-only">{full}</span>}
          </>
        )}
      </dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}

async function ProfileContent({ params }: { params: Params }) {
  const { usuario } = await params;
  const [profile, session, admin] = await Promise.all([
    getPublicProfile(usuario),
    getSession(),
    isAdmin(),
  ]);
  if (!profile) notFound();
  // Una sola dirección por jugador, con sus mayúsculas.
  if (profile.username !== usuario) {
    redirect(`/jugadores/${profile.username}`);
  }

  const {
    id,
    username,
    avatarUrl,
    nationality,
    server,
    languages,
    accounts,
    links,
    discord,
    roles,
    availability,
    teams,
    achievements,
    birthDate,
    pastContracts,
  } = profile;
  const team = mainTeam(teams);
  const role = mainRole(roles, team);
  const today = siteToday();

  // El banner: nacionalidad, equipo principal, rol principal y, si el jugador
  // lo activó, fecha de nacimiento y edad. Servidor e idiomas van en Datos.
  const facts = [
    nationality && (
      <span key="pais" className="flex items-center gap-2">
        <Flag code={nationality} height={14} />
        {countryName(nationality)}
      </span>
    ),
    team && (
      <span key="equipo" className="flex items-center gap-2">
        <span className="sr-only">Equipo principal: </span>
        <TeamBadge name={team.name} logoUrl={team.logoUrl} size={22} />
        <Link
          href={`/equipos/${team.slug}`}
          className="underline decoration-primary decoration-2 underline-offset-4 hover:decoration-current"
        >
          {team.name}
        </Link>
      </span>
    ),
    role && (
      <span key="rol" className="flex items-center gap-2">
        <span className="sr-only">Rol principal: </span>
        <RoleIcon role={role} className="size-4 text-muted-foreground" />
        {TRANSFER_ROLES[role]}
      </span>
    ),
    birthDate && (
      <span key="nacimiento" className="flex items-center gap-2">
        <Cake aria-hidden className="size-4 text-muted-foreground" />
        <span className="sr-only">Nació el </span>
        {formatDay(birthDate)}
        <span className="text-muted-foreground">
          ({ageOn(birthDate, today)} años)
        </span>
      </span>
    ),
  ].filter(Boolean);
  const isMine = session?.profile?.nombre_usuario === username;

  return (
    <>
      <header className="rounded-xl border bg-card">
        <div className="flex min-w-0 flex-wrap items-center gap-x-7 gap-y-5 p-6 sm:p-7">
          <Avatar
            url={avatarUrl}
            username={username}
            size={112}
            className="size-20 text-4xl sm:size-28"
          />
          <div className="grid min-w-0 flex-1 gap-2.5">
            <h1 className="text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">
              {username}
            </h1>
            {facts.length > 0 && (
              <ul
                aria-label="Datos del jugador"
                className="flex flex-wrap items-center gap-x-2 gap-y-1.5"
              >
                {facts.map((fact, index) => (
                  <li key={index} className="flex items-center gap-2">
                    {index > 0 && <DotSeparator />}
                    {fact}
                  </li>
                ))}
              </ul>
            )}
            <SocialLinkList links={links} discord={discord} />
          </div>
        </div>

        {/* Al pie: los datos, cada uno en un renglón, y las acciones aparte. */}
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4 border-t px-6 py-4 sm:px-7">
          <section aria-labelledby="datos" className="min-w-0 flex-1">
            <h2 id="datos" className="sr-only">
              Datos
            </h2>
            <dl className="flex flex-wrap gap-x-10 gap-y-3 text-sm">
              <ProfileDetail
                label="Servidor principal"
                items={server ? [server] : []}
              />
              <ProfileDetail
                label="Idiomas"
                items={languages.map(languageName)}
              />
              {availability.length > 0 && (
                <ProfileDetail
                  label="Disponibilidad"
                  items={availability.map((value) => AVAILABILITY[value])}
                />
              )}
            </dl>
          </section>
          {session?.profile && (
            <div className="flex flex-wrap gap-2">
              {!isMine && (
                <OpenChatButton
                  action={openDirect}
                  fields={{ nombre_usuario: username }}
                  label="Enviar mensaje"
                  variant="default"
                />
              )}
              {admin && !isMine && avatarUrl && (
                <ConfirmDialog
                  action={removeProfilePhoto}
                  fields={{ perfil_id: id }}
                  label="Quitar foto"
                  ariaLabel={`Quitar la foto de ${username}`}
                  title={`¿Quitar la foto de ${username}?`}
                  description="La foto se borra y queda en la auditoría con el motivo. El jugador puede subir otra."
                  confirmLabel="Quitar foto"
                >
                  <div className="grid gap-2">
                    <Label htmlFor="motivo_foto">Motivo</Label>
                    <Textarea
                      id="motivo_foto"
                      name="motivo"
                      required
                      maxLength={500}
                      rows={3}
                    />
                  </div>
                </ConfirmDialog>
              )}
              {isMine && (
                <>
                  {isRiotEnabled() && (
                    <Button asChild variant="outline">
                      <Link href="/perfil/riot">Cuentas de Riot</Link>
                    </Button>
                  )}
                  <Button asChild>
                    <Link href="/perfil">Editar perfil</Link>
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <DetailColumns
        side={
          <>
            <Section id="cuentas" title="Cuentas de Riot">
              {accounts.length === 0 ? (
                <Empty>Sin cuenta de Riot vinculada</Empty>
              ) : (
                <ul className="divide-y rounded-xl border bg-card">
                  {accounts.map(({ id, riotId, server, rank }) => (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <span className="grid min-w-0">
                        <span className="font-semibold [overflow-wrap:anywhere]">
                          {riotId}
                        </span>
                        <span className="text-muted-foreground">
                          {server} · <RankLabel rank={rank} />
                        </span>
                      </span>
                      <CopyButton value={riotId} label={`Copiar ${riotId}`} />
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </>
        }
      >
        <Section id="equipos" title="Equipos">
          {teams.length === 0 ? (
            <Empty>No está en ningún equipo.</Empty>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {teams.map(
                ({
                  name,
                  slug,
                  logoUrl,
                  role,
                  titles,
                  membership,
                  contract,
                }) => (
                  <li key={slug}>
                    <Link
                      href={`/equipos/${slug}`}
                      className="flex h-full items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-accent/50"
                    >
                      <TeamBadge name={name} logoUrl={logoUrl} size={52} />
                      <span className="grid min-w-0 gap-0.5">
                        <span className="font-semibold [overflow-wrap:anywhere]">
                          {name}
                        </span>
                        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          {role && <RoleIcon role={role} className="size-4" />}
                          {[titles, membership].filter(Boolean).join(" · ")}
                        </span>
                        {contract && (
                          <span className="text-sm text-muted-foreground">
                            Contrato: {contractStatus(contract, today)}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ),
              )}
            </ul>
          )}
        </Section>

        {pastContracts.length > 0 && (
          <Section id="contratos" title="Contratos anteriores">
            <ul className="divide-y rounded-xl border bg-card">
              {pastContracts.map(({ id, team, plan, endedAt, exit, early }) => (
                <li key={id} className="grid gap-0.5 px-4 py-3 text-sm">
                  <span>
                    <Link
                      href={`/equipos/${team.slug}`}
                      className="font-semibold [overflow-wrap:anywhere] hover:underline"
                    >
                      {team.nombre}
                    </Link>{" "}
                    <span className="text-muted-foreground">
                      · contrato {contractTerms(plan)}
                    </span>
                  </span>
                  <span className={early ? "" : "text-muted-foreground"}>
                    {exit} · {formatDay(toLocalDateTime(endedAt).slice(0, 10))}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section id="podios" title="Podios">
          {achievements.length === 0 ? (
            <Empty>Todavía sin podios en torneos terminados.</Empty>
          ) : (
            <ol className="divide-y rounded-xl border bg-card">
              {achievements.map(({ place, tournament, slug, team }) => (
                <li key={slug} className="flex items-center gap-4 px-4 py-3">
                  <span
                    aria-hidden
                    className={
                      place === 1
                        ? "grid size-9 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground"
                        : "grid size-9 shrink-0 place-items-center rounded-full bg-secondary font-bold"
                    }
                  >
                    {place}
                  </span>
                  <span className="grid min-w-0">
                    <span className="font-semibold">
                      {describePlacement(place)} ·{" "}
                      <Link
                        href={`/torneos/${slug}`}
                        className="[overflow-wrap:anywhere] hover:underline"
                      >
                        {tournament}
                      </Link>
                    </span>
                    {team && (
                      <span className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                        con {team.nombre}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </DetailColumns>
    </>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function ProfileSkeleton() {
  return (
    <>
      <BannerSkeleton mediaClassName="size-20 sm:size-28" footer />
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="grid gap-3">
          <HeadingBone />
          <RowListSkeleton rows={3} media />
        </div>
        <div className="grid gap-3">
          <HeadingBone />
          <RowListSkeleton rows={3} />
        </div>
      </div>
    </>
  );
}

export default function PlayerPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <Deferred fallback={<ProfileSkeleton />}>
          <ProfileContent params={params} />
        </Deferred>
      </main>
    </>
  );
}
