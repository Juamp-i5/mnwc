import { formatDateTime, TIME_ZONE_LABEL } from "@/lib/tournaments/dates";

export function TournamentDate({ iso }: { iso: string }) {
  return (
    <time dateTime={iso}>
      {formatDateTime(iso)} ({TIME_ZONE_LABEL})
    </time>
  );
}
