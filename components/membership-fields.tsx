import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  GAME_ROLES,
  MEMBER_TYPES,
  type GameRole,
  type RosterType,
} from "@/lib/teams/schemas";
import { RoleSelect } from "@/components/role-select";

/** El servidor valida que el rol esté presente salvo en staff. */
export function MembershipFields({
  idPrefix = "nuevo",
  type = "titular",
  role,
}: {
  /** Distingue los ids si hay varios en la página. */
  idPrefix?: string;
  /** Con "sin_asignar", el tipo empieza vacío: hay que elegir uno. */
  type?: RosterType;
  role?: GameRole | null;
}) {
  const typeId = `${idPrefix}-tipo`;
  const roleId = `${idPrefix}-rol`;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid content-start gap-2">
        <Label htmlFor={typeId}>Tipo</Label>
        <Select
          id={typeId}
          name="tipo"
          defaultValue={type === "sin_asignar" ? "" : type}
        >
          {type === "sin_asignar" && <option value="">Sin asignar</option>}
          {Object.entries(MEMBER_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid content-start gap-2">
        <RoleSelect
          id={roleId}
          name="rol_juego"
          label="Rol de juego"
          roles={GAME_ROLES}
          emptyLabel="Elige un rol"
          defaultValue={role}
          describedBy={`${roleId}-ayuda`}
        />
        <p id={`${roleId}-ayuda`} className="text-xs text-muted-foreground">
          Opcional para staff.
        </p>
      </div>
    </div>
  );
}
