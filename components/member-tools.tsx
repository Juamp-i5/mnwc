import {
  changeMemberRole,
  removeMember,
  setCaptain,
  setManager,
  transferOwnership,
} from "@/app/equipos/admin-actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { MembershipFields } from "@/components/membership-fields";
import { type Position } from "@/lib/teams/positions";
import { type GameRole, type MemberType } from "@/lib/teams/schemas";

type MemberToolsProps = {
  teamId: number;
  userId: string;
  username: string;
  type: MemberType;
  role: GameRole | null;
  position: Position | null;
  isCaptain: boolean;
  /** Si quien mira es el propietario: solo él pasa la propiedad. */
  viewerIsOwner: boolean;
};

/** Lo que el propietario o un manager hacen con un miembro. */
export function MemberTools({
  teamId,
  userId,
  username,
  type,
  role,
  position,
  isCaptain,
  viewerIsOwner,
}: MemberToolsProps) {
  const fields = { equipo_id: teamId, perfil_id: userId };
  const isOwner = position === "propietario";

  return (
    <details className="w-full">
      <summary className="w-fit cursor-pointer text-sm underline underline-offset-4">
        Administrar a {username}
      </summary>
      <div className="grid gap-4 pt-4">
        <ActionForm action={changeMemberRole} submitLabel="Guardar rol">
          <input type="hidden" name="equipo_id" value={teamId} />
          <input type="hidden" name="perfil_id" value={userId} />
          <MembershipFields
            // Un select no controlado no sigue los cambios de defaultValue.
            key={`${type}-${role}`}
            idPrefix={userId}
            type={type}
            role={role}
          />
        </ActionForm>
        <div className="flex flex-wrap items-start gap-2">
          <ActionForm
            action={setCaptain}
            submitLabel={isCaptain ? "Quitar capitán" : "Hacer capitán"}
          >
            <input type="hidden" name="equipo_id" value={teamId} />
            <input type="hidden" name="perfil_id" value={userId} />
            {isCaptain && <input type="hidden" name="quitar" value="1" />}
          </ActionForm>
          {!isOwner && (
            <ActionForm
              action={setManager}
              submitLabel={position === "manager" ? "Quitar manager" : "Hacer manager"}
            >
              <input type="hidden" name="equipo_id" value={teamId} />
              <input type="hidden" name="perfil_id" value={userId} />
              <input
                type="hidden"
                name="cargo"
                value={position === "manager" ? "" : "manager"}
              />
            </ActionForm>
          )}
        </div>
        {!isOwner && (
          <div className="flex flex-wrap gap-2">
            {viewerIsOwner && (
              <ConfirmDialog
                action={transferOwnership}
                fields={fields}
                label="Pasar la propiedad"
                ariaLabel={`Pasar la propiedad a ${username}`}
                title="¿Pasar la propiedad del equipo?"
                description={`${username} será el propietario y tú seguirás en el equipo sin cargo. Solo el propietario puede disolver el equipo o pasar la propiedad.`}
                confirmLabel="Pasar la propiedad"
              />
            )}
            <ConfirmDialog
              action={removeMember}
              fields={fields}
              label="Retirar"
              ariaLabel={`Retirar a ${username}`}
              title="¿Retirar del equipo?"
              description={`${username} saldrá del equipo. Podrás invitarlo de nuevo.`}
              confirmLabel="Retirar"
            />
          </div>
        )}
      </div>
    </details>
  );
}
