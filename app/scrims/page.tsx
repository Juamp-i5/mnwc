import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { ScrimCard } from "@/components/scrim-card";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getSession } from "@/lib/auth/session";
import { isServerCode } from "@/lib/riot/servers";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getServers } from "@/lib/servers";
import { getAvailableScrims, getTeamScrims } from "@/lib/scrims/queries";
import { scrimView } from "@/lib/scrims/status";
import { getMyTeams } from "@/lib/teams/queries";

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
      <ul className="grid gap-3">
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
  const requested = firstParam((await searchParams).servidor);
  // Un servidor desconocido se ignora.
  const server = isServerCode(requested) ? requested : undefined;
  const [scrims, servers] = await Promise.all([
    getAvailableScrims(server),
    getServers(),
  ]);
  return (
    <section aria-labelledby="disponibles" className="grid gap-3">
      <h2 id="disponibles" className="text-xl font-semibold">
        Disponibles
      </h2>
      <Form
        key={server}
        action="/scrims"
        aria-label="Filtrar scrims"
        className="flex flex-wrap items-end gap-3"
      >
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
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </Form>
      {scrims.length === 0 && (
        <p className="text-muted-foreground">
          {server
            ? `No hay scrims disponibles en ${server} por ahora.`
            : "No hay scrims disponibles por ahora."}
        </p>
      )}
      <ul className="grid gap-3">
        {scrims.map((scrim) => (
          <ScrimCard key={scrim.id} scrim={scrim} label="Disponible" />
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
      <main className="mx-auto grid max-w-2xl gap-8 px-5 py-12">
        <div className="grid gap-2">
          <h1 className="text-3xl font-bold">Scrims</h1>
          <p className="text-muted-foreground">
            Partidas de práctica entre equipos del mismo servidor. El
            propietario o un manager publican la fecha y otro equipo la acepta;
            cuando el anfitrión confirma, cada uno ve el Discord del otro para
            organizarse.
          </p>
        </div>
        <Suspense fallback={<p>Cargando…</p>}>
          <TeamScrims />
        </Suspense>
        <Suspense fallback={<p>Cargando…</p>}>
          <AvailableScrims searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
