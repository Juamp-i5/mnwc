import { SelectField, type Option } from "@/components/form-fields";
import { scoreOptions, WALKOVER } from "@/lib/tournaments/match";
import { type Match } from "@/lib/tournaments/match-queries";

/** Ganador y marcador; los nombres son los de reportSchema. */
export function ResultFields({
  match,
  idPrefix,
}: {
  match: Match;
  idPrefix: string;
}) {
  const sides = [match.a, match.b].filter((side) => side !== null);
  const scores: Option[] = [
    ...scoreOptions(match.bestOf).map((score): Option => [score, score]),
    [WALKOVER, "El rival no se presentó (W.O.)"],
  ];

  return (
    <>
      <input type="hidden" name="partido_id" value={match.id} />
      <SelectField
        name="ganador_id"
        id={`${idPrefix}-ganador`}
        label="Ganador"
        options={sides.map((side): Option => [side.participantId, side.team.nombre])}
      />
      <SelectField
        name="marcador"
        id={`${idPrefix}-marcador`}
        label="Marcador del ganador"
        options={scores}
      />
    </>
  );
}
