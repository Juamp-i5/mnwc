import { formatDate } from "@/lib/tournaments/dates";

/** Rango de SoloQ y cuándo se leyó de Riot. */
export function PlayerRank({
  rank,
  updatedAt,
}: {
  rank: string | null;
  updatedAt: string | null;
}) {
  return (
    <>
      {rank ?? "Sin clasificar"}
      {updatedAt && (
        <>
          {" "}
          (al <time dateTime={updatedAt}>{formatDate(updatedAt)}</time>)
        </>
      )}
    </>
  );
}
