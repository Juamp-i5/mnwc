import Link from "next/link";
import { finishTournament, startTournament } from "@/app/torneos/match-actions";
import { ActionForm } from "@/components/action-form";
import { Bracket } from "@/components/bracket";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, type Option } from "@/components/form-fields";
import { describeMatchState } from "@/lib/tournaments/match";
import {
  getBracket,
  getSeeding,
  getStandings,
  type Match,
} from "@/lib/tournaments/match-queries";
import { BEST_OF } from "@/lib/tournaments/options";
import { type Tournament } from "@/lib/tournaments/queries";
import { startBlocker } from "@/lib/tournaments/status";

const BEST_OF_OPTIONS = Object.entries(BEST_OF) as Option[];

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
        de inscripción. Las mejores semillas pasan sin jugar si faltan equipos
        para completar la llave.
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
        <SelectField
          name="mejor_de_final"
          label="Final"
          options={BEST_OF_OPTIONS}
          defaultValue={5}
        />
      </div>
    </ActionForm>
  );
}

function AdminMatches({
  tournament,
  matches,
}: {
  tournament: Tournament;
  matches: Match[];
}) {
  const inReview = matches.filter(({ state }) => state === "en_revision");
  const isDone = matches.every(({ state }) => state === "confirmado" || state === "bye");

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
      {isDone ? (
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
  const matches = hasBracket ? await getBracket(tournament.id) : [];

  return (
    <>
      {tournament.state === "finalizado" && (
        <Standings tournamentId={tournament.id} />
      )}
      {matches.length > 0 && <Bracket matches={matches} slug={tournament.slug} />}
      {canManage &&
        (tournament.state === "publicado" || tournament.state === "en_curso") && (
          <section aria-labelledby="partidos-admin" className="grid gap-3">
            <h2 id="partidos-admin" className="text-xl font-semibold">
              {tournament.state === "publicado" ? "Iniciar torneo" : "Partidos"}
            </h2>
            {tournament.state === "publicado" ? (
              <StartForm tournament={tournament} />
            ) : (
              <AdminMatches tournament={tournament} matches={matches} />
            )}
          </section>
        )}
    </>
  );
}
