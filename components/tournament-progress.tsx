import Link from "next/link";
import {
  breakTie,
  closeStage,
  finishTournament,
  generateRound,
  startTournament,
} from "@/app/torneos/match-actions";
import { ActionForm } from "@/components/action-form";
import { Bracket, MatchItem } from "@/components/bracket";
import { LocalDateTime } from "@/components/local-time";
import { GroupStage } from "@/components/group-stage";
import { PrizePayments } from "@/components/prize-payments";
import { ReasonField } from "@/components/reason-field";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, type Option } from "@/components/form-fields";
import { describeMatchState, findTies } from "@/lib/tournaments/match";
import {
  getBracket,
  getSeeding,
  getStandings,
  getStages,
  getStandingsTable,
  type Match,
  type Stage,
  type Standing,
} from "@/lib/tournaments/match-queries";
import { BEST_OF } from "@/lib/tournaments/options";
import { type Tournament } from "@/lib/tournaments/queries";
import { startBlocker } from "@/lib/tournaments/status";

const BEST_OF_OPTIONS = Object.entries(BEST_OF) as Option[];

/** Las etapas que se juegan por tabla en vez de llave. */
const hasTable = (type: string) => type === "round_robin" || type === "suizo";

/** Siembra y mejor de; la base vuelve a comprobar todo al iniciar. */
async function StartForm({ tournament }: { tournament: Tournament }) {
  const blocker = startBlocker(tournament, new Date());
  if (blocker) return <p className="text-muted-foreground">{blocker}</p>;
  const seeding = await getSeeding(tournament.id);

  return (
    <ActionForm action={startTournament} submitLabel="Iniciar torneo">
      <input type="hidden" name="torneo_id" value={tournament.id} />
      <p className="text-sm text-muted-foreground">
        Se siembra por el rango promedio de los titulares; en empate, por orden
        de inscripción.{" "}
        {tournament.format === "round_robin"
          ? "Todos juegan contra todos, una ronda tras otra."
          : tournament.format === "doble_eliminacion"
            ? "Quien pierde baja a la llave de perdedores; con dos derrotas queda fuera. Si en la gran final gana el que viene de perdedores, se juega otra."
            : tournament.format === "play_ins"
              ? "Las mejores semillas entran directo a la llave; las que no caben juegan una ronda por los lugares que faltan."
              : tournament.format === "suizo"
              ? "Se juegan una ronda tras otra, emparejados por la tabla y sin repetir cruces. Tú generas cada ronda cuando termina la anterior."
              : tournament.format === "grupos"
            ? `Se reparten en grupos de hasta ${tournament.groupSize} en serpiente por semilla; pasan ${tournament.groupQualifiers} por grupo.`
            : "Las mejores semillas pasan sin jugar si faltan equipos para completar la llave."}
      </p>
      <ol className="list-inside list-decimal rounded-xl border p-4 text-sm">
        {seeding.map(({ registrationId, team }) => (
          <li key={registrationId} className="break-words">
            {team}
          </li>
        ))}
      </ol>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="mejor_de"
          label="Partidos"
          options={BEST_OF_OPTIONS}
          defaultValue={3}
        />
        {(tournament.format === "eliminacion_directa" ||
          tournament.format === "doble_eliminacion") && (
          <SelectField
            name="mejor_de_final"
            label="Final"
            options={BEST_OF_OPTIONS}
            defaultValue={5}
          />
        )}
      </div>
    </ActionForm>
  );
}

/** Un admin rompe un empate que sigue en la tabla [S37]. */
function TieForm({
  tie,
  names,
}: {
  tie: ReturnType<typeof findTies>[number];
  names: Map<number, string>;
}) {
  const places: Option[] = tie.participantIds.map((_, index): Option => [
    index + 1,
    `${tie.position + index}.º`,
  ]);
  return (
    <div className="grid gap-2 rounded-xl border bg-card p-4">
      <h3 className="font-semibold">Empate en el {tie.position}.º lugar</h3>
      <ActionForm action={breakTie} submitLabel="Guardar desempate">
        <input type="hidden" name="etapa_id" value={tie.stageId} />
        {tie.participantIds.map((id, index) => (
          <SelectField
            key={id}
            name={`puesto_${id}`}
            id={`puesto-${tie.stageId}-${id}`}
            label={names.get(id) ?? "Equipo"}
            options={places}
            defaultValue={index + 1}
          />
        ))}
        <ReasonField id={`motivo-empate-${tie.stageId}-${tie.position}`} />
      </ActionForm>
    </div>
  );
}

/** Los que pasan de grupos o de play-ins van a la llave de eliminación directa. */
function CloseStageForm({ stage, isPlayIn }: { stage: Stage; isPlayIn: boolean }) {
  const label = isPlayIn ? "Cerrar play-ins" : "Cerrar fase de grupos";
  return (
    <div className="grid gap-2 rounded-xl border bg-card p-4">
      <h3 className="font-semibold">{label}</h3>
      <p className="text-sm text-muted-foreground">
        {isPlayIn
          ? "Los ganadores completan la llave con los que entraron directo, en el orden de la siembra."
          : `Pasan ${stage.qualifiers} por grupo a eliminación directa: todos los primeros, después los segundos, así que el 1.º del A juega contra el 2.º del B.`}
      </p>
      <ActionForm action={closeStage} submitLabel={label}>
        <input type="hidden" name="etapa_id" value={stage.id} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="mejor_de"
            id="cerrar-mejor-de"
            label="Partidos de la llave"
            options={BEST_OF_OPTIONS}
            defaultValue={3}
          />
          <SelectField
            name="mejor_de_final"
            id="cerrar-mejor-de-final"
            label="Final"
            options={BEST_OF_OPTIONS}
            defaultValue={5}
          />
        </div>
      </ActionForm>
    </div>
  );
}

function AdminMatches({
  tournament,
  matches,
  standings,
  stages,
}: {
  tournament: Tournament;
  matches: Match[];
  standings: Standing[];
  stages: Stage[];
}) {
  const names = new Map(
    matches
      .flatMap(({ a, b }) => [a, b])
      .filter((side) => side !== null)
      .map((side) => [side.participantId, side.team.nombre]),
  );
  const inReview = matches.filter(({ state }) => state === "en_revision");
  const isDone = matches.every(
    ({ state }) => state === "confirmado" || state === "bye" || state === "vacio",
  );
  // Una fase de grupos o unos play-ins abiertos se cierran antes de finalizar.
  const isPlayIn = (stage: Stage) =>
    tournament.format === "play_ins" && stage.number === 1;
  const openGroups = stages.find(
    (stage) =>
      (stage.qualifiers !== null || isPlayIn(stage)) && stage.state === "en_curso",
  );
  // Un suizo con rondas por jugar genera la siguiente antes de finalizar.
  const swiss = stages.find(({ type, state }) => type === "suizo" && state === "en_curso");
  const playedRounds = Math.max(
    0,
    ...matches.filter(({ stageId }) => stageId === swiss?.id).map(({ round }) => round),
  );
  const nextRound = swiss && playedRounds < (swiss.rounds ?? 0) ? playedRounds + 1 : null;

  return (
    <>
      {inReview.length > 0 && (
        <div className="grid gap-2">
          <h3 className="font-semibold">Partidos en revisión</h3>
          <ul className="grid gap-1">
            {inReview.map((match) => (
              <li key={match.id}>
                <Link
                  href={`/torneos/${tournament.slug}/partidos/${match.id}`}
                  className="break-words underline underline-offset-4"
                >
                  {match.a?.team.nombre} contra {match.b?.team.nombre}
                </Link>{" "}
                <span className="text-sm text-muted-foreground">
                  {describeMatchState(match.state, match.reviewReason)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {isDone &&
        findTies(standings).map((tie) => (
          <TieForm key={`${tie.stageId}-${tie.group}-${tie.position}`} tie={tie} names={names} />
        ))}
      {isDone && openGroups ? (
        <CloseStageForm stage={openGroups} isPlayIn={isPlayIn(openGroups)} />
      ) : isDone && swiss && nextRound ? (
        <div>
          <ConfirmDialog
            action={generateRound}
            fields={{ etapa_id: swiss.id }}
            label={`Generar ronda ${nextRound}`}
            title={`¿Generar la ronda ${nextRound} de ${swiss.rounds}?`}
            description="Se emparejan por la tabla sin repetir cruces; descansa el peor clasificado que no haya descansado. Se avisa a los capitanes."
            confirmLabel="Generar ronda"
            variant="default"
          />
        </div>
      ) : isDone ? (
        <div>
          <ConfirmDialog
            action={finishTournament}
            fields={{ torneo_id: tournament.id }}
            label="Finalizar torneo"
            title="¿Finalizar el torneo?"
            description="Se guardan los lugares finales y los equipos quedan libres. No se puede deshacer."
            confirmLabel="Finalizar torneo"
            variant="default"
          />
        </div>
      ) : (
        <p className="text-muted-foreground">
          Se puede finalizar cuando todos los partidos estén terminados.
        </p>
      )}
    </>
  );
}

async function Standings({ tournamentId }: { tournamentId: number }) {
  const standings = await getStandings(tournamentId);
  if (standings.length === 0) return null;
  return (
    <section aria-labelledby="posiciones" className="grid gap-3">
      <h2 id="posiciones" className="text-xl font-semibold">
        Posiciones
      </h2>
      <ol className="divide-y rounded-xl border">
        {standings.map(({ place, team }) => (
          <li key={team.slug} className="flex gap-3 p-4">
            <span className="w-10 shrink-0 text-muted-foreground">{place}.º</span>
            <Link
              href={`/equipos/${team.slug}`}
              className="min-w-0 break-words underline-offset-4 hover:underline"
            >
              {team.nombre}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Una sola ronda: cada partido da un lugar en la llave. */
function PlayInStage({ matches, slug }: { matches: Match[]; slug: string }) {
  return (
    <section aria-labelledby="play-ins" className="grid gap-3">
      <h2 id="play-ins" className="text-xl font-semibold">
        Play-ins
      </h2>
      <p className="text-sm text-muted-foreground">
        Las semillas que no caben en la llave juegan por los lugares que
        faltan; el ganador de cada partido entra a la llave.
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {matches.map((match) => (
          <MatchItem key={match.id} match={match} slug={slug} />
        ))}
      </ul>
    </section>
  );
}

/** Los partidos con fecha y hora que faltan por jugarse, del más próximo al último. */
function Calendar({ matches, slug }: { matches: Match[]; slug: string }) {
  const upcoming = matches
    .filter(
      ({ scheduledAt, state }) =>
        scheduledAt && state !== "confirmado" && state !== "bye",
    )
    .toSorted((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!));
  if (upcoming.length === 0) return null;
  return (
    <section aria-labelledby="calendario" className="grid gap-3">
      <h2 id="calendario" className="text-xl font-semibold">
        Calendario
      </h2>
      <ol className="divide-y rounded-xl border">
        {upcoming.map((match) => (
          <li key={match.id} className="grid gap-1 p-4">
            <p className="font-semibold">
              <LocalDateTime iso={match.scheduledAt!} />
            </p>
            <p className="break-words">
              {match.a?.team.nombre ?? "Por definir"} contra{" "}
              {match.b?.team.nombre ?? "Por definir"} · Mejor de {match.bestOf}
            </p>
            {match.a && match.b && (
              <Link
                href={`/torneos/${slug}/partidos/${match.id}`}
                className="w-fit text-sm underline underline-offset-4"
              >
                Ver partido
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Llave, posiciones y, para el admin, iniciar y finalizar. */
export async function TournamentProgress({
  tournament,
  canManage,
}: {
  tournament: Tournament;
  canManage: boolean;
}) {
  const hasBracket =
    tournament.state === "en_curso" || tournament.state === "finalizado";
  const [matches, stageList] = hasBracket
    ? await Promise.all([getBracket(tournament.id), getStages(tournament.id)])
    : [[], []];
  const stages = Map.groupBy(matches, ({ stageId }) => stageId);
  const tableStageIds = [...stages]
    .filter(([, list]) => hasTable(list[0].stageType))
    .map(([id]) => id);
  const standings = await getStandingsTable(tableStageIds);

  return (
    <>
      <Calendar matches={matches} slug={tournament.slug} />
      {tournament.state === "finalizado" && (
        <>
          <Standings tournamentId={tournament.id} />
          <PrizePayments tournamentId={tournament.id} canManage={canManage} />
        </>
      )}
      {[...stages].map(([stageId, list]) =>
        hasTable(list[0].stageType) ? (
          <GroupStage
            key={stageId}
            matches={list}
            standings={standings.filter((row) => row.stageId === stageId)}
            slug={tournament.slug}
          />
        ) : tournament.format === "play_ins" &&
          stageList.find(({ id }) => id === stageId)?.number === 1 ? (
          <PlayInStage key={stageId} matches={list} slug={tournament.slug} />
        ) : (
          <Bracket key={stageId} matches={list} slug={tournament.slug} />
        ),
      )}
      {canManage &&
        (tournament.state === "publicado" || tournament.state === "en_curso") && (
          <section aria-labelledby="partidos-admin" className="grid gap-3">
            <h2 id="partidos-admin" className="text-xl font-semibold">
              {tournament.state === "publicado" ? "Iniciar torneo" : "Partidos"}
            </h2>
            {tournament.state === "publicado" ? (
              <StartForm tournament={tournament} />
            ) : (
              <AdminMatches
                tournament={tournament}
                matches={matches}
                standings={standings}
                stages={stageList}
              />
            )}
          </section>
        )}
    </>
  );
}
