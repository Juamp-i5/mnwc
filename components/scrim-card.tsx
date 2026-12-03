import Link from "next/link";
import { LocalTimeRange } from "@/components/local-time";
import { TeamBadge } from "@/components/team-badge";
import { type Scrim } from "@/lib/scrims/queries";
import { describeServers, SCRIM_FORMATS } from "@/lib/scrims/status";
import { type TeamSummary } from "@/lib/teams/summary";
import { logoUrl } from "@/lib/storage-url";
import { formatRankRange } from "@/lib/tournaments/format";

export function scrimTitle({ host, rival }: Scrim) {
  return rival ? `${host.nombre} contra ${rival.nombre}` : host.nombre;
}

/** "Calificación 8.0 de 10 (3) · Rango promedio Oro II", lo que haya. */
export function describeSummary(summary?: TeamSummary): string {
  if (!summary) return "";
  return [
    summary.rating !== null &&
      `Calificación ${summary.rating.toFixed(1)} de 10 (${summary.reviews})`,
    summary.averageRank && `Rango promedio ${summary.averageRank.name}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ScrimCard({
  scrim,
  label,
  hostSummary,
}: {
  scrim: Scrim;
  label: string;
  hostSummary?: TeamSummary;
}) {
  const summary = describeSummary(hostSummary);
  return (
    <li className="grid gap-2 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="flex min-w-0 items-center gap-2.5 break-words font-semibold">
          <TeamBadge name={scrim.host.nombre} logoUrl={logoUrl(scrim.host.logo_ruta)} size={32} />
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
        <LocalTimeRange start={scrim.startsAt} end={scrim.endsAt} />
      </p>
      <p className="text-sm text-muted-foreground">
        {[
          SCRIM_FORMATS[scrim.format],
          describeServers(scrim),
          `Rango buscado: ${formatRankRange(scrim.minRank, scrim.maxRank)}`,
        ].join(" · ")}
      </p>
      {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
    </li>
  );
}
