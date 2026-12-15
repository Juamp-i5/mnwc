import { BracketDiagram } from "@/components/tournament-format/bracket-diagram";
import {
  MAX_LEAGUE_GRID,
  slotLabel,
  type Preview,
  type PreviewPhase,
} from "@/lib/tournaments/preview";
import { cn } from "@/lib/utils";

/** Equipos de ejemplo, inventados, de la semilla 1 en adelante. */
const SAMPLE_TEAMS = [
  "Lobos de Ceniza", "Halcones Rojos", "Marea Nocturna", "Cóndor Dorado",
  "Jaguares de Niebla", "Tormenta Austral", "Colmillo de Hielo", "Fénix de Cobre",
  "Coyotes del Valle", "Serpiente de Jade", "Búhos de Plata", "Relámpago Norte",
  "Lince Oscuro", "Ola Carmesí", "Ciervos de Bronce", "Zorros del Desierto",
  "Águilas de Piedra", "Escorpión Real", "Pumas del Sur", "Cuervos de Obsidiana",
  "Osos Pardos", "Lagartos de Fuego", "Bisontes Grises", "Gavilanes",
  "Tejones Bravos", "Caimanes del Río", "Truenos de Arena", "Delfines Negros",
  "Murciélagos", "Tiburones de Sal", "Volcán Errante", "Lluvia de Acero",
];

const names = Array.from(
  { length: 1024 },
  (_, i) => SAMPLE_TEAMS[i] ?? `Equipo ${i + 1}`,
);

/** Hasta aquí se dibuja; con más equipos, solo los números. */
const MAX_DRAWN = 32;

function Numbers({ items }: { items: string[] }) {
  return (
    <p className="text-sm text-muted-foreground">{items.join(" · ")}</p>
  );
}

function TooMany({ teams }: { teams: number }) {
  return (
    <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
      Con {teams} equipos el dibujo no cabe; la vista previa dibuja hasta{" "}
      {MAX_DRAWN}. Baja el cupo para verlo.
    </p>
  );
}

function Phase({ phase }: { phase: PreviewPhase }) {
  switch (phase.kind) {
    case "bracket": {
      const matches = phase.sections.reduce((sum, s) => sum + s.matches.length, 0);
      return (
        <div className="grid gap-4">
          <Numbers
            items={[
              `${phase.teams} equipos`,
              `${phase.sections[0].rounds.length} ${phase.sections[0].rounds.length === 1 ? "ronda" : "rondas"}`,
              `hasta ${matches} partidos`,
            ]}
          />
          {phase.teams > MAX_DRAWN ? (
            <TooMany teams={phase.teams} />
          ) : (
            phase.sections.map((section) => (
              <div key={section.title} className="grid gap-2">
                {phase.sections.length > 1 && (
                  <h4 className="text-sm font-semibold">{section.title}</h4>
                )}
                <BracketDiagram section={section} names={names} />
              </div>
            ))
          )}
        </div>
      );
    }
    case "groups":
      return (
        <div className="grid gap-4">
          <Numbers
            items={[
              `${phase.groups.length} grupos`,
              `pasan ${phase.qualifiers} por grupo`,
              `${phase.matches} partidos`,
            ]}
          />
          {phase.groups.length > MAX_DRAWN / 2 ? (
            <TooMany teams={phase.groups.reduce((sum, { seeds }) => sum + seeds.length, 0)} />
          ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {phase.groups.map((group) => (
              <li key={group.name} className="overflow-hidden rounded-lg border bg-background text-xs">
                <p className="border-b px-3 py-1.5 font-semibold">{group.name}</p>
                <ol>
                  {group.seeds.map((seed, index) => {
                    const passes = index < phase.qualifiers;
                    return (
                      <li
                        key={seed}
                        className={cn(
                          "flex items-center gap-2 px-3 py-1",
                          passes && "bg-primary/10 font-medium",
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            passes ? "bg-primary" : "bg-transparent",
                          )}
                        />
                        <span className="truncate">{names[seed - 1]}</span>
                        {passes && <span className="sr-only">(pasa)</span>}
                      </li>
                    );
                  })}
                </ol>
              </li>
            ))}
          </ul>
          )}
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <span aria-hidden className="size-2 rounded-full bg-primary" />
            Resaltados, los que pasarían si terminan en ese orden. El orden de
            arriba es el de las semillas, no el final.
          </p>
        </div>
      );
    case "swiss":
      return (
        <div className="grid gap-4">
          <Numbers
            items={[
              `${phase.teams} equipos`,
              `${phase.rounds} rondas`,
              "nadie queda fuera antes de terminar",
            ]}
          />
          <ol aria-label="Rondas" className="flex flex-wrap items-center gap-1.5 text-xs">
            {Array.from({ length: phase.rounds }, (_, i) => (
              <li
                key={i}
                className={cn(
                  "rounded-full border px-2.5 py-1",
                  i === 0 && "border-primary bg-primary/10 font-semibold",
                )}
              >
                Ronda {i + 1}
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">
            Ronda 1: la mitad de arriba contra la de abajo. Desde la ronda 2 se
            cruzan equipos con el mismo récord, sin repetir rival.
          </p>
          {phase.teams <= MAX_DRAWN && (
            <ul className="grid gap-2 sm:grid-cols-2">
              {phase.firstRound.map((match) => (
                <li
                  key={match.id}
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium">{slotLabel(match.a, names)}</span>
                  <span className="text-muted-foreground">vs</span>
                  <span className="truncate text-right font-medium">{slotLabel(match.b, names)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    case "league":
      return (
        <div className="grid gap-4">
          <Numbers
            items={[
              `${phase.teams} equipos`,
              `${phase.rounds} rondas`,
              `${phase.matches} partidos`,
            ]}
          />
          {phase.teams <= MAX_LEAGUE_GRID ? (
            <div tabIndex={0} role="region" aria-label="Cruces" className="overflow-x-auto">
              <table className="text-xs">
                <caption className="pb-2 text-left text-muted-foreground">
                  En qué ronda se enfrenta cada par.
                </caption>
                <thead>
                  <tr>
                    <td />
                    {phase.grid.map((_, j) => (
                      <th key={j} scope="col" className="size-7 font-medium text-muted-foreground">
                        <abbr title={names[j]}>{j + 1}</abbr>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {phase.grid.map((row, i) => (
                    <tr key={i}>
                      <th scope="row" className="truncate pr-3 text-left font-medium">
                        <span className="mr-1.5 text-muted-foreground">{i + 1}</span>
                        {names[i]}
                      </th>
                      {row.map((round, j) => (
                        <td
                          key={j}
                          className={cn(
                            "size-7 border text-center tabular-nums",
                            round === null ? "bg-muted" : "bg-background",
                          )}
                        >
                          {round ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Todos contra todos: cada equipo juega {phase.teams - 1} partidos.
            </p>
          )}
        </div>
      );
  }
}

/** La vista previa de todas las fases, una debajo de otra. */
export function FormatPreview({ preview }: { preview: Preview }) {
  if ("error" in preview) {
    return (
      <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
        {preview.error}
      </p>
    );
  }
  return (
    <div className="grid gap-6">
      {preview.phases.map((phase, index) => (
        <section key={phase.title} aria-label={phase.title} className="grid gap-3">
          {preview.phases.length > 1 && (
            <h4 className="flex items-center gap-2 text-sm font-semibold">
              <span className="grid size-5 place-items-center rounded-full bg-primary text-[0.65rem] text-primary-foreground">
                {index + 1}
              </span>
              {phase.title.replace(/^Fase \d · /, "")}
            </h4>
          )}
          <Phase phase={phase} />
        </section>
      ))}
    </div>
  );
}
