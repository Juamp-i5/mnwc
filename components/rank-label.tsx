import Image from "next/image";
import { rankCrest } from "@/lib/ranks";
import { rankRangeParts } from "@/lib/tournaments/format";
import { cn } from "@/lib/utils";

/** El rango con su logo: «[logo] Oro IV». Sin logo si el texto no es un rango. */
export function RankLabel({ rank, className }: { rank: string; className?: string }) {
  const crest = rankCrest(rank);
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
      {crest && (
        // El logo es decorativo: el rango va escrito al lado.
        <Image src={crest} alt="" width={17} height={13} unoptimized className="h-[13px] w-auto" />
      )}
      {rank}
    </span>
  );
}

/** Un rango buscado, con sus logos: «De [logo] Oro IV a [logo] Diamante II». */
export function RankRange({ min, max }: { min: string | null; max: string | null }) {
  return (
    <span className="inline-flex flex-wrap items-center whitespace-pre-wrap">
      {rankRangeParts(min, max).map((part, index) =>
        "rank" in part ? (
          <RankLabel key={index} rank={part.rank} />
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </span>
  );
}
