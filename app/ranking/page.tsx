import { ArrowDown } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { RankingTabs } from "@/components/ranking-tabs";
import { SiteHeader } from "@/components/site-header";
import { TeamBadge } from "@/components/team-badge";
import { TeamName } from "@/components/team-name";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type SearchParams } from "@/lib/search-params";
import {
  formatWinRate,
  parseRankingParams,
  RANKING_SORTS,
  type RankingSort,
} from "@/lib/teams/ranking";
import { getRanking } from "@/lib/teams/stats";
import { FiltersSkeleton, TableSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Ranking de equipos",
  description:
    "Series jugadas, ganadas y perdidas, porcentaje de victorias y podios de los equipos en los torneos de Mythical Northwest Carnaval.",
};

function sortHref(sort: RankingSort, query: string) {
  const params = new URLSearchParams({ orden: sort });
  if (query) params.set("q", query);
  return `/ranking?${params}`;
}

/** Encabezado que ordena la tabla; el activo lo dice a los lectores de pantalla. */
function SortHeader({
  column,
  sort,
  query,
}: {
  column: RankingSort;
  sort: RankingSort;
  query: string;
}) {
  const active = column === sort;
  return (
    <th
      scope="col"
      aria-sort={active ? "descending" : undefined}
      className="px-3 py-2 text-right font-semibold"
    >
      <Link
        href={sortHref(column, query)}
        className={
          active
            ? "underline decoration-primary decoration-2 underline-offset-4"
            : "text-muted-foreground hover:text-foreground"
        }
      >
        {RANKING_SORTS[column]}
        {active && (
          <ArrowDown aria-hidden className="ml-1 inline size-3.5 align-[-0.125em]" />
        )}
      </Link>
    </th>
  );
}

async function Ranking({ searchParams }: { searchParams: SearchParams }) {
  const { sort, query } = parseRankingParams(await searchParams);
  const teams = await getRanking({ sort, query });

  return (
    <>
      <Form
        key={query}
        action="/ranking"
        role="search"
        aria-label="Buscar equipos"
        className="filtros"
      >
        <input type="hidden" name="orden" value={sort} />
        <div className="grid gap-2">
          <Label htmlFor="q">Equipo</Label>
          <Input
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            maxLength={40}
            className="w-64"
          />
        </div>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
        {query && (
          <Link
            href={sortHref(sort, "")}
            className="self-center text-sm underline underline-offset-4"
          >
            Quitar búsqueda
          </Link>
        )}
      </Form>

      {teams.length === 0 ? (
        <p className="text-muted-foreground">
          {query
            ? `Ningún equipo con "${query}" ha jugado una serie todavía.`
            : "Todavía no hay series jugadas. El ranking se llena con los torneos."}
        </p>
      ) : (
        // La tabla se desplaza sola en pantallas angostas.
        <div className="overflow-x-auto rounded border">
          <table className="w-full min-w-[40rem] border-collapse text-sm tabular-nums">
            <caption className="sr-only">
              Ranking de equipos, ordenado por {RANKING_SORTS[sort].toLowerCase()}
            </caption>
            <thead className="border-b bg-muted">
              <tr>
                <th scope="col" className="sticky left-0 w-12 bg-muted px-3 py-2 text-right font-semibold">
                  #
                </th>
                <th scope="col" className="sticky left-12 bg-muted px-3 py-2 text-left font-semibold">
                  Equipo
                </th>
                {(Object.keys(RANKING_SORTS) as RankingSort[]).map((column) => (
                  <SortHeader key={column} column={column} sort={sort} query={query} />
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {teams.map((team, index) => (
                <tr key={team.slug}>
                  <td className="sticky left-0 bg-background px-3 py-2.5 text-right text-muted-foreground">
                    {index + 1}
                  </td>
                  <th scope="row" className="sticky left-12 bg-background px-3 py-2.5 text-left font-semibold">
                    <Link
                      href={`/equipos/${team.slug}`}
                      className="inline-flex items-center gap-2.5 decoration-primary decoration-2 underline-offset-4 [overflow-wrap:anywhere] hover:underline"
                    >
                      <TeamBadge name={team.name} logoUrl={team.logoUrl} size={28} />
                      <TeamName name={team.name} tag={team.tag} />
                    </Link>
                    {team.isDissolved && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        disuelto
                      </span>
                    )}
                  </th>
                  <td className="px-3 py-2.5 text-right">{team.played}</td>
                  <td className="px-3 py-2.5 text-right">{team.won}</td>
                  <td className="px-3 py-2.5 text-right">{team.lost}</td>
                  <td className="px-3 py-2.5 text-right">
                    {formatWinRate(team.winRate)}
                  </td>
                  <td className="px-3 py-2.5 text-right">{team.podiums}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function RankingPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <RankingTabs current="/ranking" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Ranking</h1>
            <p className="max-w-[60ch] text-muted-foreground">
              Series de torneos en curso y terminados. Los torneos cancelados
              no cuentan.
            </p>
          </div>
          <Link
            href="/salon-de-la-fama"
            className="font-semibold underline decoration-primary decoration-2 underline-offset-4 hover:decoration-current"
          >
            Salón de la fama
          </Link>
        </div>
        <Deferred fallback={<><FiltersSkeleton fields={1} /><TableSkeleton columns={7} rows={10} /></>}>
          <Ranking searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
