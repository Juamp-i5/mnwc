import Link from "next/link";
import { TournamentDate } from "@/components/tournament-date";
import { home } from "@/lib/site-content";
import { formatEntryFee, formatPrizePool } from "@/lib/tournaments/format";
import { getTournaments, type Tournament } from "@/lib/tournaments/queries";
import { describeStatus, isOpen } from "@/lib/tournaments/status";
import { cn } from "@/lib/utils";

const SHOWN = 2;
const MAX_PEGS = 32;
const TILT = ["-rotate-2", "rotate-[1.5deg]"];

/** El foco del gancho: encendido si se puede inscribir; fundido si no. */
function Hook({ lit = false }: { lit?: boolean }) {
  return (
    <span aria-hidden className="absolute left-1/2 top-0 grid -translate-x-1/2 justify-items-center">
      <span className={cn("foco", lit && "foco-encendido")} />
      <span className="mx-auto block h-6 w-px bg-feria-foco/60" />
    </span>
  );
}

/** Cupos como clavijas: ocupado se ve lleno, libre se ve vacío. */
function Pegs({ registered, capacity }: { registered: number; capacity: number }) {
  const label = `${registered} de ${capacity} equipos`;
  if (capacity > MAX_PEGS) return <span>{label}</span>;
  return (
    <span className="grid gap-1.5">
      <span>{label}</span>
      <span aria-hidden className="flex flex-wrap gap-1">
        {Array.from({ length: capacity }, (_, i) => (
          <span
            key={i}
            className={cn(
              "size-2.5 rounded-full border-2 border-feria-noche",
              i < registered && "bg-feria-noche",
            )}
          />
        ))}
      </span>
    </span>
  );
}

function Tag({ tournament, index, now }: { tournament: Tournament; index: number; now: Date }) {
  const open = isOpen(tournament, now);
  return (
    <li className="relative min-w-0 pt-9">
      <Hook lit={open} />
      <article
        className={cn(
          "relative grid gap-3 rounded-sm bg-feria-lona p-4 text-feria-noche shadow-[0_12px_24px_-10px_rgb(0_0_0/0.8)] transition-transform duration-200 ease-out focus-within:rotate-0 hover:rotate-0",
          TILT[index % TILT.length],
        )}
      >
        <h3 className="font-display text-xl uppercase leading-tight [overflow-wrap:anywhere]">
          <Link
            href={`/torneos/${tournament.slug}`}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none [&:focus-visible]:after:outline [&:focus-visible]:after:outline-2 [&:focus-visible]:after:outline-offset-4 [&:focus-visible]:after:outline-feria-amarillo"
          >
            {tournament.name}
          </Link>
        </h3>
        <dl className="grid gap-2 text-sm">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-feria-noche/70">Bolsa</dt>
            <dd className="font-display text-xl leading-tight text-[#a3201a] [overflow-wrap:anywhere]">{formatPrizePool(tournament.pool)}</dd>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <dt className="sr-only">Cuota</dt>
            <dd className="font-semibold">{formatEntryFee(tournament.entryFee)}</dd>
            <dt className="sr-only">Empieza</dt>
            <dd>
              <TournamentDate iso={tournament.startsAt} />
            </dd>
          </div>
          <div>
            <dt className="sr-only">Cupo</dt>
            <dd>
              <Pegs registered={tournament.registered} capacity={tournament.capacity} />
            </dd>
          </div>
        </dl>
        {/* El estado va pintado al pie del letrero. */}
        <p
          className={cn(
            "-mx-4 -mb-4 mt-1 rounded-b-sm px-4 py-2 font-display text-sm uppercase",
            open ? "bg-feria-bermellon text-feria-lona" : "bg-feria-noche/10 text-feria-noche/80",
          )}
        >
          {describeStatus(tournament, now)}
        </p>
      </article>
    </li>
  );
}

/** El tablero perforado, con o sin torneos colgados. */
export function PrizeWallFrame({
  children,
  loading = false,
}: {
  children?: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <section
      aria-labelledby="premios"
      className="tablero grid content-start gap-2 rounded-sm p-5 shadow-[0_18px_40px_-16px_rgb(0_0_0/0.8)] ring-1 ring-black/40 sm:p-6"
    >
      <h2 id="premios" className="rotulo text-lg text-feria-lona">
        {home.wall.title}
      </h2>
      {children ?? (loading ? <Empty sign={false} text="" /> : <Empty />)}
    </section>
  );
}

/** sign: false mientras carga o si falló, para no decir que no hay torneos. */
function Empty({ text = home.wall.empty, sign = true }: { text?: string; sign?: boolean }) {
  return (
    <div className="grid gap-5">
      <ul className="grid gap-6 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
        <li className="relative min-h-32 pt-9">
          <Hook />
          {sign && (
          <p className="-rotate-2 rounded-sm bg-feria-lona px-3 py-6 text-center font-display text-lg uppercase xl:text-xl text-feria-noche shadow-[0_12px_24px_-10px_rgb(0_0_0/0.8)]">
            Próximamente
          </p>
          )}
        </li>
        {/* El gancho vacío dice que aquí va un premio. */}
        <li aria-hidden className="relative hidden min-h-32 pt-9 sm:block">
          <Hook />
        </li>
      </ul>
      {text && <p className="max-w-[40ch] text-sm text-feria-foco">{text}</p>}
    </div>
  );
}

export async function PrizeWall() {
  let tournaments: Tournament[];
  try {
    tournaments = await getTournaments({ view: "activos" });
  } catch {
    return (
      <PrizeWallFrame>
        <Empty sign={false} text={home.wall.error} />
      </PrizeWallFrame>
    );
  }
  const now = new Date();
  if (tournaments.length === 0) return <PrizeWallFrame />;

  return (
    <PrizeWallFrame>
      <ul className="grid gap-6 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
        {tournaments.slice(0, SHOWN).map((tournament, index) => (
          <Tag key={tournament.slug} tournament={tournament} index={index} now={now} />
        ))}
      </ul>
      {tournaments.length > SHOWN && (
        <Link href="/torneos" className="justify-self-end pt-2 text-sm font-semibold text-feria-foco underline">
          Ver los {tournaments.length} torneos
        </Link>
      )}
    </PrizeWallFrame>
  );
}
