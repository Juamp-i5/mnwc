import { slotLabel, type BracketSection, type Slot } from "@/lib/tournaments/preview";
import { cn } from "@/lib/utils";

const WIDTH = 164;
const HEIGHT = 60;
const COLUMN_GAP = 28;
const ROW_GAP = 12;
const HEADER = 28;

/**
 * Posición de cada partido: los de una ronda inicial van uno debajo de otro;
 * los demás, a la altura media de los partidos de los que llegan.
 */
function layout(section: BracketSection) {
  // Sin Map.groupBy ni toSorted: corre en el navegador, y Safari 16 no los tiene.
  const feeders = new Map<number, BracketSection["matches"]>();
  for (const match of section.matches) {
    if (match.next === null) continue;
    feeders.set(match.next, [...(feeders.get(match.next) ?? []), match]);
  }
  const top = new Map<number, number>();
  let leaves = 0;
  const ordered = [...section.matches].sort((x, y) => x.round - y.round || x.id - y.id);
  for (const match of ordered) {
    const from = (feeders.get(match.id) ?? []).filter(({ id }) => top.has(id));
    if (from.length === 0) {
      top.set(match.id, leaves * (HEIGHT + ROW_GAP));
      leaves++;
    } else {
      top.set(match.id, from.reduce((sum, { id }) => sum + top.get(id)!, 0) / from.length);
    }
  }
  return top;
}

function SlotRow({ slot, names }: { slot: Slot; names: string[] }) {
  const text = slotLabel(slot, names);
  const isTeam = slot.kind === "seed" || slot.kind === "qualified";
  return (
    <span
      title={text}
      className={cn(
        "flex h-6 items-center gap-1.5 truncate pl-2 pr-8",
        isTeam ? "font-medium" : "text-muted-foreground",
        slot.kind === "bye" && "italic",
      )}
    >
      {slot.kind === "seed" && (
        <span className="w-4 shrink-0 text-right text-[0.65rem] tabular-nums text-muted-foreground">
          {slot.seed}
        </span>
      )}
      <span className="truncate">{text}</span>
    </span>
  );
}

/** Una llave dibujada: rondas en columnas y líneas de cada partido al siguiente. */
export function BracketDiagram({
  section,
  names,
}: {
  section: BracketSection;
  names: string[];
}) {
  const top = layout(section);
  const width = section.rounds.length * (WIDTH + COLUMN_GAP) - COLUMN_GAP;
  const height = HEADER + Math.max(...top.values()) + HEIGHT;
  const left = (round: number) => (round - 1) * (WIDTH + COLUMN_GAP);
  const byId = new Map(section.matches.map((match) => [match.id, match]));

  return (
    // Se desplaza de lado si no cabe: con teclado también.
    <div tabIndex={0} role="region" aria-label={section.title} className="overflow-x-auto pb-2">
      <div className="relative text-xs" style={{ width, height }}>
        {section.rounds.map((name, index) => (
          <p
            key={name}
            className="absolute top-0 truncate font-semibold text-muted-foreground"
            style={{ left: left(index + 1), width: WIDTH }}
          >
            {name}
          </p>
        ))}
        <svg aria-hidden className="absolute inset-0 overflow-visible" width={width} height={height}>
          {section.matches.map((match) => {
            const target = match.next === null ? undefined : byId.get(match.next);
            if (!target) return null;
            const x1 = left(match.round) + WIDTH;
            const y1 = HEADER + top.get(match.id)! + HEIGHT / 2;
            const x2 = left(target.round);
            const y2 = HEADER + top.get(target.id)! + HEIGHT / 2;
            const mid = x1 + COLUMN_GAP / 2;
            return (
              <path
                key={match.id}
                d={`M${x1} ${y1}H${mid}V${y2}H${x2}`}
                className="fill-none stroke-border"
                strokeWidth={1.5}
              />
            );
          })}
        </svg>
        <ol>
          {section.matches.map((match) => (
            <li
              key={match.id}
              className="absolute grid content-center divide-y overflow-hidden rounded-lg border bg-background"
              style={{
                left: left(match.round),
                top: HEADER + top.get(match.id)!,
                width: WIDTH,
                height: HEIGHT,
              }}
            >
              <span className="absolute right-1.5 top-1 text-[0.6rem] font-semibold text-muted-foreground">
                P{match.id}
                <span className="sr-only">:</span>
              </span>
              <SlotRow slot={match.a} names={names} />
              <SlotRow slot={match.b} names={names} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
