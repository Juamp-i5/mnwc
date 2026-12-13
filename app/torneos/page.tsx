import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { TournamentCard } from "@/components/tournament-card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { isAdmin } from "@/lib/auth/session";
import { firstParam, type SearchParams } from "@/lib/search-params";
import {
  getDrafts,
  getTournaments,
  type TournamentFilters,
} from "@/lib/tournaments/queries";
import { FORMATS, type Format } from "@/lib/tournaments/options";
import { ListSectionSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Torneos",
  description: "Torneos de League of Legends para equipos en la región LAN.",
};

const VIEWS = { activos: "Próximos y en curso", terminados: "Terminados" };

/** Un filtro desconocido se ignora. */
async function readFilters(
  searchParams: SearchParams,
): Promise<TournamentFilters> {
  const { estado, formato } = await searchParams;
  const format = firstParam(formato);
  return {
    view: firstParam(estado) === "terminados" ? "terminados" : "activos",
    format:
      format && Object.hasOwn(FORMATS, format) ? (format as Format) : undefined,
  };
}

async function AdminTools() {
  if (!(await isAdmin())) return null;
  const drafts = await getDrafts();
  const now = new Date();

  return (
    <section aria-labelledby="borradores" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="borradores" className="text-xl font-semibold">
          Borradores
        </h2>
        <Button asChild>
          <Link href="/torneos/crear">Crear torneo</Link>
        </Button>
      </div>
      {drafts.length === 0 && (
        <p className="text-muted-foreground">No hay borradores.</p>
      )}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {drafts.map((draft) => (
          <TournamentCard key={draft.slug} tournament={draft} now={now} />
        ))}
      </ul>
    </section>
  );
}

async function Tournaments({ searchParams }: { searchParams: SearchParams }) {
  const filters = await readFilters(searchParams);
  const tournaments = await getTournaments(filters);
  const now = new Date();

  return (
    <section aria-labelledby="lista" className="grid gap-4">
      <h2 id="lista" className="text-xl font-semibold">
        {VIEWS[filters.view]}
      </h2>
      <Form
        // Un select no controlado no sigue los cambios de defaultValue.
        key={`${filters.view}-${filters.format}`}
        action="/torneos"
        aria-label="Filtrar torneos"
        className="filtros"
      >
        <div className="grid gap-2">
          <Label htmlFor="estado">Estado</Label>
          <Select id="estado" name="estado" defaultValue={filters.view}>
            {Object.entries(VIEWS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="formato">Formato</Label>
          <Select id="formato" name="formato" defaultValue={filters.format ?? ""}>
            <option value="">Todos</option>
            {Object.entries(FORMATS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </Form>
      {tournaments.length === 0 && (
        <p className="text-muted-foreground">No hay torneos con estos filtros.</p>
      )}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tournaments.map((tournament) => (
          <TournamentCard
            key={tournament.slug}
            tournament={tournament}
            now={now}
          />
        ))}
      </ul>
    </section>
  );
}

export default function TournamentsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Torneos</h1>
        <Suspense>
          <AdminTools />
        </Suspense>
        <Deferred fallback={<ListSectionSkeleton fields={2} />}>
          <Tournaments searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
