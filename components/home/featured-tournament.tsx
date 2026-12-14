import Image from "next/image";
import Link from "next/link";
import { TournamentDate } from "@/components/tournament-date";
import { CountPop } from "@/components/ui/count-pop";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { home } from "@/lib/site-content";
import {
  formatEntryFee,
  formatPrizePool,
} from "@/lib/tournaments/format";
import { FORMATS } from "@/lib/tournaments/options";
import { getTournaments, type Tournament } from "@/lib/tournaments/queries";
import { describeStatus, isOpen } from "@/lib/tournaments/status";
import { RankRange } from "@/components/rank-label";

/** Sin torneos: el lema y a dónde ir mientras se anuncia el primero. */
function Welcome({ text }: { text: string }) {
  return (
    <Card className="relative isolate grid content-end gap-4 overflow-hidden p-7 lg:col-span-2 lg:p-10">
      {/* El logo de fondo llena el espacio que deja el panel de al lado. */}
      <Image
        src="/images/logo.png"
        width={1797}
        height={971}
        alt=""
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-10 -z-10 hidden w-[34rem] max-w-none opacity-[0.05] invert dark:invert-0 lg:block"
      />
      <h1 className="text-3xl font-bold tracking-tight lg:text-4xl">
        {home.motto.before} {home.motto.main} {home.motto.after}
      </h1>
      <p className="max-w-[60ch] text-muted-foreground">{home.text}</p>
      <p className="text-sm text-muted-foreground">{text}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/scrims">Buscar scrims</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/torneos">Ver torneos</Link>
        </Button>
      </div>
    </Card>
  );
}

/** El torneo que conviene ver primero: uno con inscripciones abiertas, si hay. */
function pick(tournaments: Tournament[], now: Date) {
  return tournaments.find((t) => isOpen(t, now)) ?? tournaments[0];
}

export async function FeaturedTournament() {
  let tournaments: Tournament[];
  try {
    tournaments = await getTournaments({ view: "activos" });
  } catch {
    return <Welcome text={home.wall.error} />;
  }
  const now = new Date();
  if (tournaments.length === 0) return <Welcome text={home.wall.empty} />;

  const tournament = pick(tournaments, now);
  const open = isOpen(tournament, now);
  const filled = Math.min(100, Math.round((tournament.registered / tournament.capacity) * 100));
  const others = tournaments.length - 1;

  return (
    <Card className="grid gap-6 p-7 lg:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1.5">
          <span
            className={
              open
                ? "justify-self-start rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary"
                : "justify-self-start rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-muted-foreground"
            }
          >
            {describeStatus(tournament, now)}
          </span>
          <h1 className="text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">
            <Link href={`/torneos/${tournament.slug}`} className="hover:underline">
              {tournament.name}
            </Link>
          </h1>
          {tournament.description && (
            <p className="line-clamp-2 max-w-[65ch] text-muted-foreground">
              {tournament.description}
            </p>
          )}
        </div>
        <div className="text-right">
          <div className="text-xs text-muted-foreground">Bolsa</div>
          <div className="text-2xl font-bold">{formatPrizePool(tournament.pool)}</div>
        </div>
      </div>

      <dl className="grid gap-4 border-t pt-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Inicio</dt>
          <dd className="mt-0.5 text-sm font-semibold">
            <TournamentDate iso={tournament.startsAt} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Formato</dt>
          <dd className="mt-0.5 text-sm font-semibold">{FORMATS[tournament.format]}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Cuota</dt>
          <dd className="mt-0.5 text-sm font-semibold">{formatEntryFee(tournament.entryFee)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Rango</dt>
          <dd className="mt-0.5 text-sm font-semibold">
            <RankRange min={tournament.minRank} max={tournament.maxRank} />
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-4">
        <div className="grid min-w-60 flex-1 gap-1.5">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Equipos inscritos</span>
            <span className="font-semibold">
              <CountPop value={tournament.registered} memoryKey={`inscritos:${tournament.id}`} /> de{" "}
              {tournament.capacity}
            </span>
          </div>
          <div aria-hidden className="h-1.5 rounded-full bg-secondary">
            <div className="h-1.5 rounded-full bg-primary" style={{ width: `${filled}%` }} />
          </div>
        </div>
        {open && (
          <Button asChild>
            <Link href={`/torneos/${tournament.slug}/inscribir`}>Inscribir equipo</Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link href={`/torneos/${tournament.slug}`}>Ver torneo</Link>
        </Button>
      </div>
      {others > 0 && (
        <Link
          href="/torneos"
          className="justify-self-start text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {others === 1 ? "Ver el otro torneo" : `Ver los otros ${others} torneos`}
        </Link>
      )}
    </Card>
  );
}
