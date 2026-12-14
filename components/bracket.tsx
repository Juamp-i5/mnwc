import Link from "next/link";
import { LocalDateTime } from "@/components/local-time";
import { TeamName } from "@/components/team-name";
import {
  describeMatchState,
  formatScore,
  stageRoundName,
  type BracketSide,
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
      {side ? (
        <Link
          href={`/equipos/${side.team.slug}`}
          className="underline-offset-4 hover:underline"
        >
          <TeamName name={side.team.nombre} tag={side.team.tag} />
        </Link>
      ) : (
        "Por definir"
      )}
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
      {match.scheduledAt && !isBye && (
        <p className="text-muted-foreground">
          <LocalDateTime iso={match.scheduledAt} />
        </p>
      )}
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

const SIDES: BracketSide[] = ["principal", "perdedores", "gran_final"];

/**
 * Eliminación directa o doble, ronda por ronda. En doble, primero ganadores,
 * luego perdedores y la gran final. Los partidos que no se juegan no se
 * muestran.
 */
export function Bracket({ matches, slug }: { matches: Match[]; slug: string }) {
  const sides = Map.groupBy(
    matches.filter(({ state }) => state !== "vacio"),
    ({ bracket }) => bracket,
  );
  const totals = new Map(
    SIDES.map((side) => [
      side,
      Math.max(0, ...matches.filter(({ bracket }) => bracket === side).map(({ round }) => round)),
    ]),
  );
  const rounds = SIDES.flatMap((side) =>
    [...Map.groupBy(sides.get(side) ?? [], ({ round }) => round)].map(
      ([round, list]) => ({ side, round, list }),
    ),
  );

  return (
    <section aria-labelledby="llave" className="grid gap-4">
      <h2 id="llave" className="text-xl font-semibold">
        Llave
      </h2>
      {rounds.map(({ side, round, list }) => (
        <section
          key={`${side}-${round}`}
          aria-labelledby={`ronda-${side}-${round}`}
          className="grid gap-2"
        >
          <h3 id={`ronda-${side}-${round}`} className="font-semibold">
            {stageRoundName(
              { stageType: list[0].stageType, bracket: side, round },
              totals.get(side)!,
            )}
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
