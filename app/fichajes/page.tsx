import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { invitePlayer } from "@/app/equipos/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { describeSummary } from "@/components/scrim-card";
import { SelectField, type Option } from "@/components/form-fields";
import { LinkedText } from "@/components/linked-text";
import { ContractFields } from "@/components/contract-fields";
import { MembershipFields } from "@/components/membership-fields";
import { RoleTags } from "@/components/role-tags";
import { PageHeading } from "@/components/page-heading";
import { SiteHeader } from "@/components/site-header";
import { TeamBadge } from "@/components/team-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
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
  TRANSFER_ROLES,
  type TransferRole,
} from "@/lib/transfers/options";
import {
  getPlayerListings,
  getTeamAds,
  type TransferFilters,
} from "@/lib/transfers/queries";
import { cn } from "@/lib/utils";
import { RankLabel, RankRange } from "@/components/rank-label";
import { ButtonBone, CardGridSkeleton, FiltersSkeleton, TextLines, TitleBone } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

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

async function TeamAds({ filters }: { filters: TransferFilters }) {
  const ads = await getTeamAds(filters);
  if (ads.length === 0) {
    return <p className="text-muted-foreground">Ningún equipo busca con estos filtros.</p>;
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {ads.map((ad) => {
        const summary = describeSummary(ad.summary);
        return (
          <li key={ad.id} className="grid gap-3 rounded-xl border bg-card p-4">
            <div className="grid gap-1">
              <h3 className="flex items-center gap-3 break-words text-lg font-semibold">
                <TeamBadge name={ad.team.nombre} logoUrl={logoUrl(ad.team.logo_ruta)} size={40} />
                <Link
                  href={`/equipos/${ad.team.slug}`}
                  className="underline-offset-4 hover:underline"
                >
                  {ad.team.tag && `[${ad.team.tag}] `}
                  {ad.team.nombre}
                </Link>
              </h3>
              {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
            </div>
            <RoleTags roles={ad.roles} labels={TRANSFER_ROLES} />
            <p className="text-sm text-muted-foreground">
              {ad.servers.join(", ")} · SoloQ <RankRange min={ad.minRank} max={ad.maxRank} />
              {ad.languages.length > 0 && ` · ${ad.languages.map(languageName).join(", ")}`}
            </p>
            <p className="whitespace-pre-line break-words">
              <LinkedText text={ad.description} />
            </p>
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
          </li>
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
  if (players.length === 0) {
    return <p className="text-muted-foreground">Ningún jugador busca con estos filtros.</p>;
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {players.map((player) => (
        <li key={player.userId} className="grid gap-3 rounded-xl border bg-card p-4">
          <div className="flex items-center gap-3">
            <Avatar
              url={player.avatarUrl}
              username={player.username}
              size={48}
              className="size-12 text-xl"
            />
            <div className="grid min-w-0">
              <h3 className="break-words text-lg font-semibold">
                <Link
                  href={`/jugadores/${player.username}`}
                  className="underline-offset-4 hover:underline"
                >
                  {player.username}
                </Link>
              </h3>
              <p className="text-sm text-muted-foreground">
                {[
                  player.servers.join(", "),
                  player.languages.length > 0 && player.languages.map(languageName).join(", "),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <RoleTags roles={player.roles} labels={TRANSFER_ROLES} ranked />
          {player.accounts.length > 0 ? (
            <ul className="grid gap-0.5 text-sm">
              {player.accounts.map(({ riotId, server, rank }) => (
                <li key={server}>
                  <span className="font-semibold">{riotId}</span> · {server} · <RankLabel rank={rank} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Sin cuenta de Riot vinculada.</p>
          )}
          {player.availability.length > 0 && (
            <p className="text-sm">
              Disponible: {player.availability.map((slot) => AVAILABILITY[slot]).join(", ")}
            </p>
          )}
          {player.note && (
            <p className="whitespace-pre-line break-words text-muted-foreground">
              <LinkedText text={player.note} />
            </p>
          )}
          {managed.length > 0 && session?.profile?.nombre_usuario !== player.username && (
            <details>
              <summary className="w-fit cursor-pointer text-sm underline underline-offset-4">
                Invitar a {player.username}
              </summary>
              <div className="pt-3">
                <ActionForm action={invitePlayer} submitLabel="Enviar invitación">
                  <input type="hidden" name="nombre_usuario" value={player.username} />
                  <SelectField
                    name="equipo_id"
                    id={`equipo-${player.userId}`}
                    label="Equipo"
                    options={managed.map(({ team }): Option => [team.id, team.nombre])}
                  />
                  <MembershipFields idPrefix={player.userId} />
                  <ContractFields idPrefix={`contrato-${player.userId}`} />
                  <div className="grid gap-2">
                    <Label htmlFor={`nota-${player.userId}`}>Nota (opcional)</Label>
                    <Textarea
                      id={`nota-${player.userId}`}
                      name="nota"
                      rows={2}
                      maxLength={500}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Le llega como invitación al equipo; la acepta o la rechaza.
                  </p>
                </ActionForm>
              </div>
            </details>
          )}
        </li>
      ))}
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
    <nav aria-label="Secciones de fichajes" className="grid content-start gap-5 lg:sticky lg:top-24">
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
          <Form
            key={JSON.stringify([view, filters])}
            action="/fichajes"
            aria-label="Filtrar fichajes"
            className="filtros"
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
                <div className="grid gap-2">
                  <Label htmlFor="rango_min">Rango: desde</Label>
                  <Select id="rango_min" name="rango_min" defaultValue={filters.minRankId ?? ""}>
                    {rankOptions}
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="rango_max">Hasta</Label>
                  <Select id="rango_max" name="rango_max" defaultValue={filters.maxRankId ?? ""}>
                    {rankOptions}
                  </Select>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="outline">
                Filtrar
              </Button>
              <Link href={`/fichajes?ver=${view}`} className="text-sm underline underline-offset-4">
                Quitar filtros
              </Link>
            </div>
          </Form>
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
