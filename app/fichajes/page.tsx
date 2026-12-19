import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ExpandableText } from "@/components/expandable-text";
import { LinkedText } from "@/components/linked-text";
import { RoleIcon } from "@/components/role-icon";
import { ApplyDialog, WithdrawApplicationButton } from "@/components/transfers/apply-dialog";
import { DetailsDialog } from "@/components/transfers/details-dialog";
import { InviteDialog } from "@/components/transfers/invite-dialog";
import { PageHeading } from "@/components/page-heading";
import { SiteHeader } from "@/components/site-header";
import { TeamBadge } from "@/components/team-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getSession } from "@/lib/auth/session";
import { LANGUAGE_CODES, languageName } from "@/lib/profile/details";
import { isServerCode } from "@/lib/riot/servers";
import { logoUrl } from "@/lib/storage-url";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getServers } from "@/lib/servers";
import { getMyTeams } from "@/lib/teams/queries";
import { getRanks } from "@/lib/tournaments/queries";
import {
  AVAILABILITY,
  suggestedPlace,
  TRANSFER_ROLES,
  type TransferRole,
} from "@/lib/transfers/options";
import {
  getMyApplications,
  getPlayerListings,
  getTeamAds,
  type TransferFilters,
} from "@/lib/transfers/queries";
import { cn } from "@/lib/utils";
import { RankLabel, RankRange } from "@/components/rank-label";
import { ButtonBone, CardGridSkeleton, FiltersSkeleton, TextLines, TitleBone } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";
import { FilterForm } from "@/components/filter-form";
import { RankSelect } from "@/components/rank-select";

export const metadata: Metadata = {
  title: "Fichajes",
  description:
    "Equipos de League of Legends que buscan jugadores y jugadores que buscan equipo.",
};

type View = "equipos" | "jugadores";

/** Un filtro desconocido se ignora. */
function readFilters(params: Record<string, string | string[] | undefined>) {
  const view: View = firstParam(params.ver) === "jugadores" ? "jugadores" : "equipos";
  const role = firstParam(params.rol);
  const server = firstParam(params.servidor);
  const language = firstParam(params.idioma);
  const rank = (value: string | undefined) => {
    const id = Number(value);
    return Number.isInteger(id) && id >= 1 && id <= 31 ? id : undefined;
  };
  const filters: TransferFilters = {
    role: role && Object.hasOwn(TRANSFER_ROLES, role) ? (role as TransferRole) : undefined,
    server: isServerCode(server) ? server : undefined,
    language: language && (LANGUAGE_CODES as readonly string[]).includes(language) ? language : undefined,
    rankId: rank(firstParam(params.rango)),
    minRankId: rank(firstParam(params.rango_min)),
    maxRankId: rank(firstParam(params.rango_max)),
  };
  return { view, filters };
}

/** Una etiqueta del encabezado de la tarjeta. */
function Chip({ children }: { children: React.ReactNode }) {
  return (
    <li className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold">{children}</li>
  );
}

/** Datos separados por un punto, sin los vacíos. */
function MetaLine({ items }: { items: React.ReactNode[] }) {
  const shown = items.filter(Boolean);
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      {shown.map((item, index) => (
        <span key={index} className="flex items-center gap-2">
          {index > 0 && <span aria-hidden>•</span>}
          {item}
        </span>
      ))}
    </p>
  );
}

/**
 * La tarjeta de fichajes: a la izquierda quién es y qué busca; a la derecha,
 * un recuadro por rol con su acción.
 */
function TransferCard({
  main,
  roles,
  rolesLabel,
}: {
  main: React.ReactNode;
  roles: React.ReactNode;
  rolesLabel: string;
}) {
  return (
    <li className="grid overflow-hidden rounded-xl border bg-card md:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="grid content-start gap-3 p-5">{main}</div>
      <div className="border-t bg-muted/40 p-3 md:border-l md:border-t-0">
        <ul aria-label={rolesLabel} className="grid gap-2">
          {roles}
        </ul>
      </div>
    </li>
  );
}

function RoleBox({
  role,
  label,
  detail,
  children,
}: {
  role: string;
  label: string;
  detail?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li className="grid gap-1.5 rounded-lg bg-background/70 p-3">
      <p className="flex items-center gap-2 font-semibold">
        <RoleIcon role={role} className="size-5" />
        {label}
      </p>
      {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
      {children}
    </li>
  );
}

async function TeamAds({ filters }: { filters: TransferFilters }) {
  const [ads, session] = await Promise.all([getTeamAds(filters), getSession()]);
  const userId = session?.profile ? session.userId : null;
  const [myTeams, applications] = userId
    ? await Promise.all([getMyTeams(userId), getMyApplications(userId)])
    : [[], []];
  const memberOf = new Set(myTeams.map(({ team }) => team.id));
  if (ads.length === 0) {
    return <p className="text-muted-foreground">Ningún equipo busca con estos filtros.</p>;
  }
  return (
    <ul className="grid gap-4">
      {ads.map((ad) => {
        const summary = ad.summary;
        const chips = [
          ad.team.tag,
          summary?.rating != null && `★ ${summary.rating.toFixed(1)} (${summary.reviews})`,
          summary?.averageRank && `Rango promedio ${summary.averageRank.name}`,
        ].filter(Boolean);
        return (
          <TransferCard
            key={ad.id}
            rolesLabel={`Roles que busca ${ad.team.nombre}`}
            main={
              <>
                {chips.length > 0 && (
                  <ul aria-label="Equipo" className="flex flex-wrap gap-1.5">
                    {chips.map((chip) => (
                      <Chip key={String(chip)}>{chip}</Chip>
                    ))}
                  </ul>
                )}
                <h3 className="flex items-center gap-3 break-words text-xl font-bold">
                  <TeamBadge
                    name={ad.team.nombre}
                    logoUrl={logoUrl(ad.team.logo_ruta)}
                    size={40}
                  />
                  <Link
                    href={`/equipos/${ad.team.slug}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {ad.team.nombre}
                  </Link>
                </h3>
                <MetaLine
                  items={[
                    ad.servers.join(", "),
                    <span key="rango">
                      SoloQ <RankRange min={ad.minRank} max={ad.maxRank} />
                    </span>,
                    ad.languages.length > 0 && ad.languages.map(languageName).join(", "),
                  ]}
                />
                <ExpandableText>
                  <LinkedText text={ad.description} />
                </ExpandableText>
                {ad.roster.length > 0 && (
                  <details>
                    <summary className="w-fit cursor-pointer text-sm underline underline-offset-4">
                      Roster actual ({ad.roster.length})
                    </summary>
                    <ul className="mt-2 grid gap-1 text-sm">
                      {ad.roster.map(({ username, membership }) => (
                        <li key={username}>
                          <Link
                            href={`/jugadores/${username}`}
                            className="underline-offset-4 hover:underline"
                          >
                            {username}
                          </Link>{" "}
                          <span className="text-muted-foreground">· {membership}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div>
                  <DetailsDialog
                    target={{ kind: "equipo", slug: ad.team.slug }}
                    name={ad.team.nombre}
                  />
                </div>
              </>
            }
            roles={ad.roles.map((role) => {
              const pending = applications.find(({ teamId }) => teamId === ad.team.id);
              return (
                <RoleBox
                  key={role}
                  role={role}
                  label={TRANSFER_ROLES[role]}
                  detail={
                    <>
                      SoloQ <RankRange min={ad.minRank} max={ad.maxRank} />
                    </>
                  }
                >
                  {!session?.profile ? (
                    <Button asChild size="sm" variant="outline" className="w-fit">
                      <Link href="/auth/login?next=%2Ffichajes">Postularme</Link>
                    </Button>
                  ) : memberOf.has(ad.team.id) ? null : pending ? (
                    pending.role === role && (
                      <>
                        <p className="text-sm font-medium">Te postulaste a este rol.</p>
                        <WithdrawApplicationButton
                          applicationId={pending.id}
                          label={`Retirar mi postulación a ${ad.team.nombre}`}
                        />
                      </>
                    )
                  ) : (
                    <ApplyDialog
                      teamId={ad.team.id}
                      teamName={ad.team.nombre}
                      role={role}
                      roleLabel={TRANSFER_ROLES[role]}
                    />
                  )}
                </RoleBox>
              );
            })}
          />
        );
      })}
    </ul>
  );
}

async function PlayerListings({ filters }: { filters: TransferFilters }) {
  const [players, session] = await Promise.all([getPlayerListings(filters), getSession()]);
  const managed = session?.profile
    ? (await getMyTeams(session.userId)).filter(({ canManage }) => canManage)
    : [];
  const teams = managed.map(({ team }) => ({ id: team.id, name: team.nombre }));
  if (players.length === 0) {
    return <p className="text-muted-foreground">Ningún jugador busca con estos filtros.</p>;
  }
  return (
    <ul className="grid gap-4">
      {players.map((player) => {
        const canInvite =
          teams.length > 0 && session?.profile?.nombre_usuario !== player.username;
        return (
          <TransferCard
            key={player.userId}
            rolesLabel={`Roles de ${player.username}`}
            main={
              <>
                {player.availability.length > 0 && (
                  <ul aria-label="Disponibilidad" className="flex flex-wrap gap-1.5">
                    {player.availability.map((slot) => (
                      <Chip key={slot}>{AVAILABILITY[slot]}</Chip>
                    ))}
                  </ul>
                )}
                <h3 className="flex items-center gap-3 break-words text-xl font-bold">
                  <Avatar
                    url={player.avatarUrl}
                    username={player.username}
                    size={40}
                    className="size-10 text-lg"
                  />
                  <Link
                    href={`/jugadores/${player.username}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {player.username}
                  </Link>
                </h3>
                <MetaLine
                  items={[
                    player.servers.join(", "),
                    player.languages.length > 0 &&
                      player.languages.map(languageName).join(", "),
                  ]}
                />
                {player.accounts.length > 0 ? (
                  <ul aria-label="Cuentas de Riot" className="grid gap-0.5 text-sm">
                    {player.accounts.map(({ riotId, server, rank }) => (
                      <li key={server}>
                        <span className="font-semibold">{riotId}</span> · {server} ·{" "}
                        <RankLabel rank={rank} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Sin cuenta de Riot vinculada.</p>
                )}
                {player.note && (
                  <ExpandableText className="text-muted-foreground">
                    <LinkedText text={player.note} />
                  </ExpandableText>
                )}
                <div>
                  <DetailsDialog
                    target={{ kind: "jugador", username: player.username }}
                    name={player.username}
                    variant="outline"
                  />
                </div>
              </>
            }
            roles={player.roles.map((role, index) => (
              <RoleBox
                key={role}
                role={role}
                label={`${index + 1}. ${TRANSFER_ROLES[role]}`}
                detail={index === 0 ? "Rol principal" : "Otro rol"}
              >
                {canInvite && (
                  <InviteDialog
                    username={player.username}
                    roleLabel={TRANSFER_ROLES[role]}
                    role={suggestedPlace(role).role}
                    type={suggestedPlace(role).type}
                    teams={teams}
                  />
                )}
              </RoleBox>
            ))}
          />
        );
      })}
    </ul>
  );
}

/** Cada sección con su propio botón para publicar: no se mezclan. */
const SECTIONS: Record<
  View,
  { title: string; description: string; action: { href: string; label: string } }
> = {
  equipos: {
    title: "Equipos que buscan jugadores",
    description: "Anuncios de equipos con los roles y el rango que buscan.",
    action: { href: "/fichajes/anuncio", label: "Crear anuncio" },
  },
  jugadores: {
    title: "Jugadores que buscan equipo",
    description: "Fichas de jugadores libres, con sus roles, rango y disponibilidad.",
    action: { href: "/fichajes/ficha", label: "Publicar mi ficha" },
  },
};

function TransfersNav({ view }: { view: View }) {
  const item = (href: string, label: string, current: boolean) => (
    <li>
      <Link
        href={href}
        aria-current={current ? "page" : undefined}
        className={cn(
          "flex min-h-10 items-center rounded-md px-3 text-sm font-medium transition-colors",
          current
            ? "bg-primary/15 text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        {label}
      </Link>
    </li>
  );
  const group = (title: string, items: React.ReactNode) => (
    <div className="grid gap-1">
      <p className="px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <ul className="grid gap-0.5">{items}</ul>
    </div>
  );
  return (
    <nav aria-label="Secciones de fichajes" className="grid grid-cols-2 content-start gap-5 lg:sticky lg:top-24 lg:grid-cols-1">
      {group(
        "Buscar",
        <>
          {item("/fichajes?ver=equipos", "Equipos", view === "equipos")}
          {item("/fichajes?ver=jugadores", "Jugadores", view === "jugadores")}
        </>,
      )}
      {group(
        "Publicar",
        <>
          {item("/fichajes/ficha", "Mi ficha", false)}
          {item("/fichajes/anuncio", "Anuncio de mi equipo", false)}
        </>,
      )}
    </nav>
  );
}

async function Transfers({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { view, filters } = readFilters(params);
  const [servers, ranks] = await Promise.all([getServers(), getRanks()]);
  const rankOptions = [
    <option key="" value="">
      Cualquiera
    </option>,
    ...ranks.map(({ id, name }) => (
      <option key={id} value={id}>
        {name}
      </option>
    )),
  ];
  const section = SECTIONS[view];

  return (
    <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <TransfersNav view={view} />
      <div className="grid content-start gap-6">
        <PageHeading
          title={section.title}
          description={section.description}
          actions={
            <Button asChild>
              <Link href={section.action.href}>{section.action.label}</Link>
            </Button>
          }
        />
          <FilterForm
            key={JSON.stringify([view, filters])}
            action="/fichajes"
            label="Filtrar fichajes"
          >
            <input type="hidden" name="ver" value={view} />
            <div className="grid gap-2">
              <Label htmlFor="rol">Rol</Label>
              <Select id="rol" name="rol" defaultValue={filters.role ?? ""}>
                <option value="">Cualquiera</option>
                {Object.entries(TRANSFER_ROLES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="servidor">Servidor</Label>
              <Select id="servidor" name="servidor" defaultValue={filters.server ?? ""}>
                <option value="">Todos</option>
                {servers.map(({ code, name }) => (
                  <option key={code} value={code}>
                    {code} · {name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="idioma">Idioma</Label>
              <Select id="idioma" name="idioma" defaultValue={filters.language ?? ""}>
                <option value="">Cualquiera</option>
                {LANGUAGE_CODES.map((code) => (
                  <option key={code} value={code}>
                    {languageName(code)}
                  </option>
                ))}
              </Select>
            </div>
            {view === "equipos" ? (
              <div className="grid gap-2">
                <Label htmlFor="rango">Tu rango</Label>
                <Select id="rango" name="rango" defaultValue={filters.rankId ?? ""}>
                  {rankOptions}
                </Select>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <RankSelect
                  id="rango_min"
                  name="rango_min"
                  label="Rango: desde"
                  ranks={ranks}
                  edge="min"
                  emptyLabel="Cualquiera"
                  defaultValue={filters.minRankId}
                />
                <RankSelect
                  id="rango_max"
                  name="rango_max"
                  label="Hasta"
                  ranks={ranks}
                  edge="max"
                  emptyLabel="Cualquiera"
                  defaultValue={filters.maxRankId}
                />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Link href={`/fichajes?ver=${view}`} className="text-sm underline underline-offset-4">
                Quitar filtros
              </Link>
            </div>
          </FilterForm>
          <section aria-labelledby="resultados" className="grid gap-3">
            <h2 id="resultados" className="sr-only">
              {view === "equipos" ? "Equipos que buscan" : "Jugadores que buscan equipo"}
            </h2>
            {view === "equipos" ? (
              <TeamAds filters={filters} />
            ) : (
              <PlayerListings filters={filters} />
            )}
          </section>
      </div>
    </div>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function TransfersSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="grid content-start gap-2">
        <TextLines count={5} />
      </div>
      <div className="grid content-start gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <TitleBone />
          <ButtonBone className="w-36" />
        </div>
        <FiltersSkeleton fields={4} />
        <CardGridSkeleton media lines={3} />
      </div>
    </div>
  );
}

export default function TransfersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl px-5 pb-16 pt-8 sm:px-8">
        <Deferred fallback={<TransfersSkeleton />}>
          <Transfers searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
