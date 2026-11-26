import Link from "next/link";
import {
  describeMatchState,
  formatScore,
  roundName,
} from "@/lib/tournaments/match";
import { type Match } from "@/lib/tournaments/match-queries";
import { cn } from "@/lib/utils";

function Side({
  side,
  isWinner,
}: {
  side: Match["a"];
  isWinner: boolean;
}) {
  return (
    <span
      className={cn(
        "min-w-0 break-words",
        isWinner ? "font-semibold" : "text-muted-foreground",
      )}
    >
      {side?.team.nombre ?? "Por definir"}
      {isWinner && <span className="sr-only"> (ganador)</span>}
    </span>
  );
}

export function MatchItem({
  match,
  slug,
  label,
}: {
  match: Match;
  slug: string;
  /** Por ejemplo, el grupo. */
  label?: string;
}) {
  const score = formatScore(match);
  const isBye = match.state === "bye";
  return (
    <li className="grid gap-1 rounded-xl border p-3 text-sm">
      {label && <p className="text-xs text-muted-foreground">{label}</p>}
      <Side side={match.a} isWinner={!isBye && match.winnerId === match.a?.participantId} />
      {!isBye && (
        <Side
          side={match.b}
          isWinner={match.winnerId === match.b?.participantId}
        />
      )}
      <p className="text-muted-foreground">
        {[describeMatchState(match.state, match.reviewReason), score]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {!isBye && match.a && match.b && (
        <Link
          href={`/torneos/${slug}/partidos/${match.id}`}
          className="w-fit underline underline-offset-4"
          aria-label={`Ver partido: ${match.a.team.nombre} contra ${match.b.team.nombre}`}
        >
          Ver partido
        </Link>
      )}
    </li>
  );
}

/** Eliminación directa, ronda por ronda. */
export function Bracket({ matches, slug }: { matches: Match[]; slug: string }) {
  const totalRounds = Math.max(...matches.map(({ round }) => round));
  const rounds = Map.groupBy(matches, ({ round }) => round);

  return (
    <section aria-labelledby="llave" className="grid gap-4">
      <h2 id="llave" className="text-xl font-semibold">
        Llave
      </h2>
      {[...rounds].map(([round, list]) => (
        <section
          key={round}
          aria-labelledby={`ronda-${round}`}
          className="grid gap-2"
        >
          <h3 id={`ronda-${round}`} className="font-semibold">
            {roundName(round, totalRounds)}
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {list.map((match) => (
              <MatchItem key={match.id} match={match} slug={slug} />
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
