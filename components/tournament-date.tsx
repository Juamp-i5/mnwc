import { LocalDateTime } from "@/components/local-time";

/** Día y hora en la zona horaria de quien mira. */
export function TournamentDate({ iso }: { iso: string }) {
  return <LocalDateTime iso={iso} />;
}
