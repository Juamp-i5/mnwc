import { registerTeam } from "@/app/torneos/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PlayerRank } from "@/components/player-rank";
import { formatMembership } from "@/lib/teams/format";
import { getRanks, type Tournament } from "@/lib/tournaments/queries";
import { describeProblem, missingStarters } from "@/lib/tournaments/registration";
import { reviewRegistration } from "@/lib/tournaments/registration-queries";

/** Quién entra y quién no. La base vuelve a comprobar todo al inscribir. */
export async function RegistrationReview({
  tournament,
  team,
}: {
  tournament: Tournament;
  team: { id: number; nombre: string };
}) {
  const [candidates, ranks] = await Promise.all([
    reviewRegistration(tournament.id, team.id),
    getRanks(),
  ]);
  const rankNames = new Map(ranks.map(({ id, name }) => [id, name]));
  const missing = missingStarters(candidates);

  return (
    <>
      {candidates.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {candidates.map((player) => (
            <li key={player.userId} className="grid gap-1 p-4">
              <p className="break-all font-medium">{player.username}</p>
              <p className="text-sm text-muted-foreground">
                {formatMembership(player.type, player.role)}
                {player.problem !== "sin_cuenta" && (
                  <>
                    {" · "}
                    <PlayerRank
                      rank={rankNames.get(player.rankId ?? 0) ?? null}
                      updatedAt={player.rankUpdatedAt}
                    />
                  </>
                )}
              </p>
              <p className="text-sm">
                {player.problem
                  ? `No entra: ${describeProblem(player.problem)}.`
                  : "Entra."}
              </p>
            </li>
          ))}
        </ul>
      )}
      {missing > 0 ? (
        <p>
          {missing === 1
            ? "Falta 1 titular que cumpla los requisitos."
            : `Faltan ${missing} titulares que cumplan los requisitos.`}
        </p>
      ) : (
        <div>
          <ConfirmDialog
            action={registerTeam}
            fields={{
              torneo_id: tournament.id,
              equipo_id: team.id,
              slug: tournament.slug,
            }}
            label="Inscribir"
            ariaLabel={`Inscribir a ${team.nombre}`}
            title={`¿Inscribir a ${team.nombre}?`}
            description={`Se avisará a los jugadores que entran en ${tournament.name}. Después no podrás dar de baja al equipo ni cambiar a los inscritos, y no se podrá disolver hasta que el torneo termine.`}
            confirmLabel="Inscribir equipo"
            variant="default"
          />
        </div>
      )}
    </>
  );
}
