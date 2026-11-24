import {
  changeMemberRole,
  removeMember,
  transferCaptaincy,
} from "@/app/equipos/admin-actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { MembershipFields } from "@/components/membership-fields";
import { type GameRole, type MemberType } from "@/lib/teams/schemas";

type MemberToolsProps = {
  teamId: number;
  userId: string;
  username: string;
  type: MemberType;
  role: GameRole | null;
  isCaptain: boolean;
};

export function MemberTools({
  teamId,
  userId,
  username,
  type,
  role,
  isCaptain,
}: MemberToolsProps) {
  const fields = { equipo_id: teamId, perfil_id: userId };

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
        {!isCaptain && (
          <div className="flex flex-wrap gap-2">
            <ConfirmDialog
              action={transferCaptaincy}
              fields={fields}
              label="Hacer capitán"
              ariaLabel={`Hacer capitán a ${username}`}
              title="¿Transferir la capitanía?"
              description={`${username} será capitán y tú dejarás de administrar el equipo.`}
              confirmLabel="Transferir"
            />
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
