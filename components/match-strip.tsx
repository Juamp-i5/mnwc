import Link from "next/link";
import { connection } from "next/server";
import { LocalShortDateTime } from "@/components/local-time";
import { TeamName } from "@/components/team-name";
import { getStripCandidates } from "@/lib/tournaments/match-queries";
import { stripMatches } from "@/lib/tournaments/strip";

/** Barra horizontal con los partidos en juego y los próximos; nada si no hay. */
export async function MatchStrip() {
  // La barra depende de la hora: se arma en cada petición.
  await connection();
  let matches;
  try {
    const now = new Date();
    matches = stripMatches(await getStripCandidates(now), now);
  } catch {
    // La barra es un extra: si falla, la página sigue sin ella.
    return null;
  }
  if (matches.length === 0) return null;

  return (
    <section aria-label="Barra de partidos" className="border-b bg-card/60">
      <div className="mx-auto flex max-w-7xl overflow-x-auto px-5 sm:px-8">
        <h2 className="flex shrink-0 items-center pr-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Partidos
        </h2>
        <ul className="flex">
          {matches.map((match) => (
            <li key={match.id} className="shrink-0 border-l">
              <Link
                href={`/torneos/${match.tournament.slug}/partidos/${match.id}`}
                className="grid gap-0.5 px-5 py-2.5 text-sm transition-colors hover:bg-accent"
              >
                {match.live ? (
                  <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-live">
                    <span aria-hidden className="size-1.5 rounded-full bg-live" />
                    En juego
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <LocalShortDateTime iso={match.time} />
                  </span>
                )}
                <span className="font-semibold">
                  <TeamName name={match.a.nombre} tag={match.a.tag} short />{" "}
                  <span className="font-normal text-muted-foreground">vs</span>{" "}
                  <TeamName name={match.b.nombre} tag={match.b.tag} short />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
