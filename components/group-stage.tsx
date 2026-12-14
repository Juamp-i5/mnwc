import { MatchItem } from "@/components/bracket";
import { TeamName } from "@/components/team-name";
import { groupName } from "@/lib/tournaments/match";
import { type Match, type Standing } from "@/lib/tournaments/match-queries";

type Team = NonNullable<Match["a"]>["team"];

/** El equipo de cada participante, sacado de sus partidos. */
function teamNames(matches: Match[]) {
  return new Map(
    matches
      .flatMap(({ a, b }) => [a, b])
      .filter((side) => side !== null)
      .map((side) => [side.participantId, side.team]),
  );
}

function StandingTeam({ team }: { team?: Team }) {
  return team ? <TeamName name={team.nombre} tag={team.tag} /> : null;
}

function StandingsTable({
  standings,
  names,
  caption,
  isSwiss,
}: {
  standings: Standing[];
  names: Map<number, Team>;
  caption: string;
  isSwiss: boolean;
}) {
  return (
    // La tabla se desplaza sola en pantallas angostas, no la página.
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-left text-muted-foreground">
          <tr>
            <th scope="col" className="p-3 font-medium">Pos.</th>
            <th scope="col" className="p-3 font-medium">Equipo</th>
            <th scope="col" className="p-3 text-right font-medium">
              <abbr title="Jugados">PJ</abbr>
            </th>
            <th scope="col" className="p-3 text-right font-medium">
              <abbr title="Ganados">G</abbr>
            </th>
            <th scope="col" className="p-3 text-right font-medium">
              <abbr title="Perdidos">P</abbr>
            </th>
            <th scope="col" className="p-3 text-right font-medium">Juegos</th>
            {isSwiss && (
              <th scope="col" className="p-3 text-right font-medium">
                <abbr title="Buchholz: victorias de sus rivales">Bu.</abbr>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y border-t">
          {standings.map((row) => (
            <tr key={row.participantId}>
              <td className="p-3">{row.position}</td>
              <th scope="row" className="break-words p-3 text-left font-medium">
                <StandingTeam team={names.get(row.participantId)} />
              </th>
              <td className="p-3 text-right">{row.played}</td>
              <td className="p-3 text-right">{row.won}</td>
              <td className="p-3 text-right">{row.lost}</td>
              <td className="whitespace-nowrap p-3 text-right">
                {row.gamesFor}-{row.gamesAgainst}
              </td>
              {isSwiss && <td className="p-3 text-right">{row.buchholz}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Round robin: posiciones y partidos ronda por ronda. */
export function GroupStage({
  matches,
  standings,
  slug,
}: {
  matches: Match[];
  standings: Standing[];
  slug: string;
}) {
  const names = teamNames(matches);
  const rounds = Map.groupBy(matches, ({ round }) => round);
  const groups = Map.groupBy(standings, ({ group }) => group ?? 1);
  const hasGroups = groups.size > 1;
  const isSwiss = matches[0]?.stageType === "suizo";

  return (
    <>
      <section aria-labelledby="posiciones-liga" className="grid gap-3">
        <h2 id="posiciones-liga" className="text-xl font-semibold">
          {hasGroups ? "Grupos" : "Tabla"}
        </h2>
        {[...groups].map(([group, rows]) => (
          <div key={group} className="grid gap-2">
            {hasGroups && <h3 className="font-semibold">{groupName(group)}</h3>}
            <StandingsTable
              standings={rows}
              names={names}
              caption={`Posiciones${hasGroups ? ` del ${groupName(group)}` : ""}`}
              isSwiss={isSwiss}
            />
          </div>
        ))}
        <p className="text-sm text-muted-foreground">
          {isSwiss
            ? "Desempate: Buchholz (victorias de sus rivales), diferencia de juegos y enfrentamiento directo. El que descansa gana la ronda."
            : "Desempate: enfrentamiento directo y diferencia de juegos."}{" "}
          Si sigue, lo decide un admin.
        </p>
      </section>
      <section aria-labelledby="calendario" className="grid gap-4">
        <h2 id="calendario" className="text-xl font-semibold">
          Calendario
        </h2>
        {[...rounds].map(([round, list]) => (
          <section key={round} aria-labelledby={`jornada-${round}`} className="grid gap-2">
            <h3 id={`jornada-${round}`} className="font-semibold">
              Ronda {round}
            </h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {list.map((match) => (
                <MatchItem
                  key={match.id}
                  match={match}
                  slug={slug}
                  label={hasGroups && match.group ? groupName(match.group) : undefined}
                />
              ))}
            </ul>
          </section>
        ))}
      </section>
    </>
  );
}
