import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ScrimCard } from "@/components/scrim-card";
import { SiteHeader } from "@/components/site-header";
import { TimeZoneInput } from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getSession } from "@/lib/auth/session";
import { isServerCode } from "@/lib/riot/servers";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getServers } from "@/lib/servers";
import { matchesFilters, parseScrimFilters } from "@/lib/scrims/filters";
import { getAvailableScrims, getTeamScrims } from "@/lib/scrims/queries";
import { scrimView } from "@/lib/scrims/status";
import { getMyTeams } from "@/lib/teams/queries";
import { getTeamSummaries } from "@/lib/teams/summary";
import { getRanks } from "@/lib/tournaments/queries";
import { ListSectionSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Scrims",
  description:
    "Scrims de League of Legends entre equipos de cualquier servidor: publica una o acepta la de otro equipo.",
};

async function getCaptainedIds() {
  const session = await getSession();
  if (!session?.profile) return null;
  const teams = await getMyTeams(session.userId);
  return teams.filter(({ canManage }) => canManage).map(({ team }) => team.id);
}

async function TeamScrims() {
  const captained = await getCaptainedIds();
  if (captained === null) {
    return (
      <p className="text-muted-foreground">
        <Link href="/auth/login" className="underline underline-offset-4">
          Entra
        </Link>{" "}
        para publicar una scrim o aceptar la de otro equipo.
      </p>
    );
  }
  if (captained.length === 0) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-muted-foreground">
          Para publicar o aceptar scrims necesitas ser propietario o manager de un equipo.
        </p>
        <Button asChild variant="outline">
          <Link href="/equipos/crear">Crear equipo</Link>
        </Button>
      </div>
    );
  }

  const scrims = await getTeamScrims(captained);
  const now = new Date();
  return (
    <section aria-labelledby="tus-scrims" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tus-scrims" className="text-xl font-semibold">
          Scrims de tus equipos
        </h2>
        <Button asChild>
          <Link href="/scrims/crear">Publicar scrim</Link>
        </Button>
      </div>
      {scrims.length === 0 && (
        <p className="text-muted-foreground">
          Tus equipos no tienen scrims pendientes.
        </p>
      )}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {scrims.map((scrim) => (
          <ScrimCard
            key={scrim.id}
            scrim={scrim}
            label={scrimView(scrim, captained, now).label}
          />
        ))}
      </ul>
    </section>
  );
}

async function AvailableScrims({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const requested = firstParam(params.servidor);
  // Un filtro desconocido se ignora.
  const server = isServerCode(requested) ? requested : undefined;
  const filters = parseScrimFilters(params);
  const [found, servers, ranks] = await Promise.all([
    getAvailableScrims(server),
    getServers(),
    getRanks(),
  ]);
  const summaries = await getTeamSummaries(
    found.map(({ hostId, server: played }) => ({ id: hostId, server: played })),
  );
  const scrims = found.filter((scrim) =>
    matchesFilters(scrim, summaries.get(scrim.hostId)?.averageRank?.id ?? null, filters),
  );
  const isFiltered =
    server !== undefined ||
    filters.minRankId !== null ||
    filters.maxRankId !== null ||
    filters.day !== null;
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

  return (
    <section aria-labelledby="disponibles" className="grid gap-3">
      <h2 id="disponibles" className="text-xl font-semibold">
        Disponibles
      </h2>
      <Form
        key={JSON.stringify([server, filters])}
        action="/scrims"
        aria-label="Filtrar scrims"
        className="filtros"
      >
        <TimeZoneInput />
        <div className="grid gap-2">
          <Label htmlFor="servidor">Servidor</Label>
          <Select id="servidor" name="servidor" defaultValue={server ?? ""}>
            <option value="">Todos los servidores</option>
            {servers.map(({ code, name }) => (
              <option key={code} value={code}>
                {code} · {name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="fecha">Día</Label>
          <Input id="fecha" name="fecha" type="date" defaultValue={filters.day ?? ""} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rango_min">Rango promedio: desde</Label>
          <Select
            id="rango_min"
            name="rango_min"
            defaultValue={filters.minRankId ?? ""}
          >
            {rankOptions}
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rango_max">Rango promedio: hasta</Label>
          <Select
            id="rango_max"
            name="rango_max"
            defaultValue={filters.maxRankId ?? ""}
          >
            {rankOptions}
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          {isFiltered && (
            <Link href="/scrims" className="text-sm underline underline-offset-4">
              Quitar filtros
            </Link>
          )}
        </div>
      </Form>
      {scrims.length === 0 && (
        <p className="text-muted-foreground">
          {isFiltered
            ? "No hay scrims disponibles con estos filtros."
            : "No hay scrims disponibles por ahora."}
        </p>
      )}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {scrims.map((scrim) => (
          <ScrimCard
            key={scrim.id}
            scrim={scrim}
            label="Disponible"
            hostSummary={summaries.get(scrim.hostId)}
          />
        ))}
      </ul>
    </section>
  );
}

export default function ScrimsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <div className="grid gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Scrims</h1>
          <p className="max-w-[75ch] text-muted-foreground">
            Partidas de práctica entre equipos. El propietario o un manager
            publican el horario y otro equipo la acepta, tal cual o proponiendo
            cambios; cuando el anfitrión confirma, cada uno ve el Discord del
            otro. Después de jugar, cada equipo califica al otro.
          </p>
        </div>
        <Deferred fallback={<ListSectionSkeleton count={3} lines={3} />}>
          <TeamScrims />
        </Deferred>
        <Deferred fallback={<ListSectionSkeleton fields={4} lines={3} />}>
          <AvailableScrims searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
