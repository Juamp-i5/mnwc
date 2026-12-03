import { LocalDate } from "@/components/local-time";
import { RankLabel } from "@/components/rank-label";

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
      <RankLabel rank={rank ?? "Sin clasificar"} />
      {updatedAt && (
        <>
          {" "}
          (al <LocalDate iso={updatedAt} />)
        </>
      )}
    </>
  );
}
