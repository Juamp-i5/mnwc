import Link from "next/link";
import { TournamentDate } from "@/components/tournament-date";
import { type Scrim } from "@/lib/scrims/queries";
import { describeServers, SCRIM_FORMATS } from "@/lib/scrims/status";
import { formatRankRange } from "@/lib/tournaments/format";

export function scrimTitle({ host, rival }: Scrim) {
  return rival ? `${host.nombre} contra ${rival.nombre}` : host.nombre;
}

export function ScrimCard({ scrim, label }: { scrim: Scrim; label: string }) {
  return (
    <li className="grid gap-2 rounded-xl border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 break-words font-semibold">
          <Link
            href={`/scrims/${scrim.id}`}
            className="underline-offset-4 hover:underline"
          >
            {scrimTitle(scrim)}
          </Link>
        </h3>
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
      <p className="text-sm">
        <TournamentDate iso={scrim.startsAt} />
      </p>
      <p className="text-sm text-muted-foreground">
        {[
          SCRIM_FORMATS[scrim.format],
          describeServers(scrim),
          `Rango buscado: ${formatRankRange(scrim.minRank, scrim.maxRank)}`,
        ].join(" · ")}
      </p>
    </li>
  );
}
