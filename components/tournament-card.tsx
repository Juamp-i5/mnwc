import Link from "next/link";
import { CountPop } from "@/components/ui/count-pop";
import { TournamentDate } from "@/components/tournament-date";
import { formatEntryFee, formatPrizePool } from "@/lib/tournaments/format";
import { type Tournament } from "@/lib/tournaments/queries";
import { FORMATS } from "@/lib/tournaments/options";
import { describeStatus } from "@/lib/tournaments/status";

export function TournamentCard({
  tournament,
  now,
}: {
  tournament: Tournament;
  now: Date;
}) {
  return (
    <li className="grid gap-2 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 break-words font-semibold">
          <Link
            href={`/torneos/${tournament.slug}`}
            className="underline-offset-4 hover:underline"
          >
            {tournament.name}
          </Link>
        </h3>
        <span className="text-sm text-muted-foreground">
          {describeStatus(tournament, now)}
        </span>
      </div>
      <p className="text-sm">
        Empieza el <TournamentDate iso={tournament.startsAt} />
      </p>
      <p className="text-sm text-muted-foreground">
        {FORMATS[tournament.format]} · {tournament.region} ·{" "}
        <CountPop value={tournament.registered} memoryKey={`inscritos:${tournament.id}`} /> de{" "}
        {tournament.capacity} equipos · {formatEntryFee(tournament.entryFee)} ·{" "}
        {formatPrizePool(tournament.pool)}
      </p>
    </li>
  );
}
