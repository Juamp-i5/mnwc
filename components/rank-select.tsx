import Image from "next/image";
import { IconSelect } from "@/components/ui/icon-select";
import { rankCrest, rankOptions, type RankEdge, type RankRow } from "@/lib/ranks";

/*
  Rango mínimo o máximo: solo ligas, cada una con su logo. Envía el id del
  rango, como el select de antes.
*/
export function RankSelect({
  id,
  name,
  label,
  ranks,
  edge,
  defaultValue,
  emptyLabel,
}: {
  id: string;
  name: string;
  label: string;
  ranks: (RankRow & { name: string })[];
  edge: RankEdge;
  defaultValue?: number | null;
  /** La primera opción, sin límite de rango: «Sin límite», «Cualquiera». */
  emptyLabel: string;
}) {
  const items = [
    { value: "", text: emptyLabel },
    ...rankOptions(ranks, edge, defaultValue ?? null).map(({ value, text, league }) => {
      const crest = rankCrest(league);
      return {
        value: String(value),
        text,
        icon: crest && (
          <Image src={crest} alt="" width={20} height={16} unoptimized className="h-4 w-5 object-contain" />
        ),
      };
    }),
  ];
  return (
    <IconSelect
      id={id}
      name={name}
      label={label}
      items={items}
      defaultValue={defaultValue == null ? "" : String(defaultValue)}
    />
  );
}
