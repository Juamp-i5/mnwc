import { LocalDate } from "@/components/local-time";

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
          (al <LocalDate iso={updatedAt} />)
        </>
      )}
    </>
  );
}
