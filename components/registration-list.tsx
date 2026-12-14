import Link from "next/link";
import { CountPop } from "@/components/ui/count-pop";
import { cancelRegistration, releasePlayer } from "@/app/torneos/actions";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { TeamBadge } from "@/components/team-badge";
import { PlayerRank } from "@/components/player-rank";
import { ReasonField } from "@/components/reason-field";
import { logoUrl } from "@/lib/storage-url";
import { formatMembership } from "@/lib/teams/format";
import { type Tournament } from "@/lib/tournaments/queries";
import {
  getRegistrations,
  type Registration,
} from "@/lib/tournaments/registration-queries";
import { isCancelable } from "@/lib/tournaments/status";

function RegisteredTeam({
  registration: { id, team, players },
  canManage,
}: {
  registration: Registration;
  canManage: boolean;
}) {
  return (
    <li className="grid gap-3 p-4">
      <Link
        href={`/equipos/${team.slug}`}
        className="flex w-fit items-center gap-3 break-words font-medium underline-offset-4 hover:underline"
      >
        <TeamBadge name={team.nombre} logoUrl={logoUrl(team.logo_ruta)} size={36} />
        {team.nombre}
      </Link>
      <details>
        <summary className="w-fit cursor-pointer text-sm underline underline-offset-4">
          Jugadores de {team.nombre}
        </summary>
        <ul className="grid gap-3 pt-3">
          {players.map((player) => (
            <li
              key={player.userId}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  url={player.avatarUrl}
                  username={player.username}
                  size={32}
                  className="size-8 text-sm"
                />
                <div className="min-w-0">
                <p className="break-all">{player.username}</p>
                <p className="text-sm text-muted-foreground">
                  {formatMembership(player.type, player.role)} ·{" "}
                  <PlayerRank
                    rank={player.rank}
                    updatedAt={player.rankUpdatedAt}
                  />
                </p>
                </div>
              </div>
              {canManage && (
                <ConfirmDialog
                  action={releasePlayer}
                  fields={{ inscripcion_id: id, jugador_id: player.userId }}
                  label="Liberar"
                  ariaLabel={`Liberar a ${player.username}`}
                  title="¿Liberar al jugador?"
                  description={`${player.username} saldrá de la inscripción de ${team.nombre} y podrá inscribirse con otro equipo. No se puede deshacer.`}
                  confirmLabel="Liberar"
                >
                  <ReasonField id={`motivo-${id}-${player.userId}`} />
                </ConfirmDialog>
              )}
            </li>
          ))}
        </ul>
      </details>
      {canManage && (
        <div>
          <ConfirmDialog
            action={cancelRegistration}
            fields={{ inscripcion_id: id }}
            label="Cancelar inscripción"
            ariaLabel={`Cancelar inscripción de ${team.nombre}`}
            title="¿Cancelar la inscripción?"
            description={`${team.nombre} dejará su lugar y sus jugadores quedarán libres. No se puede deshacer.`}
            confirmLabel="Cancelar inscripción"
          >
            <ReasonField id={`motivo-${id}`} />
          </ConfirmDialog>
        </div>
      )}
    </li>
  );
}

/** Equipos inscritos. La base comprueba que quien corrige sea admin. */
export async function RegistrationList({
  tournament: { id, state, capacity },
  isAdmin,
}: {
  tournament: Pick<Tournament, "id" | "state" | "capacity">;
  isAdmin: boolean;
}) {
  const registrations = await getRegistrations(id);

  return (
    <section aria-labelledby="inscritos" className="grid gap-3">
      <h2 id="inscritos" className="text-xl font-semibold">
        Equipos inscritos (
        <CountPop value={registrations.length} memoryKey={`inscritos:${id}`} /> de {capacity})
      </h2>
      {registrations.length === 0 ? (
        <p className="text-muted-foreground">No hay equipos inscritos.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {registrations.map((registration) => (
            <RegisteredTeam
              key={registration.id}
              registration={registration}
              canManage={isAdmin && isCancelable(state)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
