import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { TeamBadge } from "@/components/team-badge";
import { TournamentDate } from "@/components/tournament-date";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { describePlacement } from "@/lib/profile/achievements";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { SLUG_PATTERN } from "@/lib/slug";
import {
  getFinishedTournaments,
  getRanking,
  getTournamentPodium,
} from "@/lib/teams/stats";
import { cn } from "@/lib/utils";
import { FiltersSkeleton, RowListSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Salón de la fama",
  description:
    "Los equipos con más campeonatos y podios en los torneos de Mythical Northwest Carnaval.",
};

function Medal({ place, className }: { place: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-bold",
        place === 1
          ? "bg-primary text-primary-foreground"
          : "border-2 border-current",
        className,
      )}
    >
      {place}
    </span>
  );
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** Todos los equipos con podio, por campeonatos y luego por los demás lugares. */
async function AllTime() {
  const teams = (await getRanking({ sort: "podios", query: "" }))
    .filter(({ podiums }) => podiums > 0)
    .toSorted(
      (a, b) =>
        b.titles - a.titles ||
        b.runnerUps - a.runnerUps ||
        b.thirds - a.thirds ||
        a.name.localeCompare(b.name, "es"),
    );

  if (teams.length === 0) {
    return (
      <p className="text-muted-foreground">
        Todavía no termina ningún torneo. El primer podio abre el salón.
      </p>
    );
  }

  return (
    <ol className="divide-y rounded border">
      {teams.map((team) => (
        <li
          key={team.slug}
          className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
        >
          <Medal
            place={team.titles > 0 ? 1 : team.runnerUps > 0 ? 2 : 3}
            className="size-10 text-lg"
          />
          <div className="grid min-w-0">
            <Link
              href={`/equipos/${team.slug}`}
              className="inline-flex items-center gap-2.5 font-semibold decoration-primary decoration-2 underline-offset-4 [overflow-wrap:anywhere] hover:underline"
            >
              <TeamBadge name={team.name} logoUrl={team.logoUrl} size={32} />
              {team.name}
            </Link>
            {team.isDissolved && (
              <span className="text-xs text-muted-foreground">Equipo disuelto</span>
            )}
          </div>
          <p className="col-span-2 text-sm text-muted-foreground sm:col-span-1 sm:text-right">
            {[
              team.titles > 0 && plural(team.titles, "campeonato", "campeonatos"),
              team.runnerUps > 0 && plural(team.runnerUps, "segundo lugar", "segundos lugares"),
              team.thirds > 0 && plural(team.thirds, "tercer lugar", "terceros lugares"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </li>
      ))}
    </ol>
  );
}

// Alturas de los escalones: el 1.º en medio y más alto.
const STEP = { 1: "sm:h-36", 2: "sm:h-28", 3: "sm:h-20" } as const;

async function TournamentPodium({ slug }: { slug: string }) {
  const podium = await getTournamentPodium(slug);
  if (!podium) notFound();

  return (
    <section aria-labelledby="podio" className="grid gap-4">
      <div className="grid gap-1">
        <h2 id="podio" className="text-xl font-semibold">
          <Link
            href={`/torneos/${podium.slug}`}
            className="underline decoration-primary decoration-2 underline-offset-4 [overflow-wrap:anywhere] hover:decoration-current"
          >
            {podium.name}
          </Link>
        </h2>
        <p className="text-sm text-muted-foreground">
          Empezó el <TournamentDate iso={podium.startsAt} />
        </p>
      </div>
      {/* En pantallas anchas, la tarima: 2.º, 1.º y 3.º. */}
      <ol className="grid gap-3 sm:grid-cols-3 sm:items-end">
        {([1, 2, 3] as const).map((place) => {
          const teams = podium.places.filter((entry) => entry.place === place);
          return (
            <li
              key={place}
              className={cn(
                "flex flex-col items-center justify-end gap-3 text-center",
                place === 1 && "sm:order-2",
                place === 2 && "sm:order-1",
                place === 3 && "sm:order-3",
              )}
            >
              {teams.length === 0 ? (
                <span className="text-muted-foreground">Sin equipo</span>
              ) : (
                <ul className="grid gap-1">
                  {teams.map(({ team }) => (
                    <li key={team.slug}>
                      <Link
                        href={`/equipos/${team.slug}`}
                        className={cn(
                          "inline-flex items-center gap-2 font-semibold decoration-primary decoration-2 underline-offset-4 [overflow-wrap:anywhere] hover:underline",
                          place === 1 && "text-lg",
                        )}
                      >
                        <TeamBadge name={team.name} logoUrl={team.logoUrl} size={place === 1 ? 40 : 32} />
                        {team.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {/* El escalón, con su lugar pintado. */}
              <div
                className={cn(
                  "grid h-16 w-full content-center justify-items-center gap-1 rounded-t-sm shadow-[0_12px_24px_-14px_rgb(0_0_0/0.7)]",
                  STEP[place],
                  place === 1
                    ? "bg-primary text-primary-foreground"
                    : "border-x border-t bg-card",
                )}
              >
                <span aria-hidden className="text-3xl font-bold leading-none sm:text-4xl">
                  {place}
                </span>
                <span className="text-xs font-semibold uppercase tracking-wide">
                  {describePlacement(place)}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

async function HallOfFame({ searchParams }: { searchParams: SearchParams }) {
  const requested = firstParam((await searchParams).torneo) ?? "";
  // Un valor que no puede ser un slug se trata como "todos".
  const slug = SLUG_PATTERN.test(requested) ? requested : "";
  const tournaments = await getFinishedTournaments();

  return (
    <>
      {tournaments.length > 0 && (
        <Form
          key={slug}
          action="/salon-de-la-fama"
          aria-label="Filtrar por torneo"
          className="filtros"
        >
          <div className="grid gap-2">
            <Label htmlFor="torneo">Torneo</Label>
            <Select id="torneo" name="torneo" defaultValue={slug}>
              <option value="">Todos los torneos</option>
              {tournaments.map((tournament) => (
                <option key={tournament.slug} value={tournament.slug}>
                  {tournament.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" variant="outline">
            Ver
          </Button>
        </Form>
      )}
      {slug ? <TournamentPodium slug={slug} /> : <AllTime />}
    </>
  );
}

export default function HallOfFamePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Salón de la fama</h1>
            <p className="max-w-[60ch] text-muted-foreground">
              Los podios de los torneos terminados.
            </p>
          </div>
          <Link
            href="/ranking"
            className="font-semibold underline decoration-primary decoration-2 underline-offset-4 hover:decoration-current"
          >
            Ver el ranking
          </Link>
        </div>
        <Deferred fallback={<><FiltersSkeleton fields={1} /><RowListSkeleton rows={6} media /></>}>
          <HallOfFame searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
