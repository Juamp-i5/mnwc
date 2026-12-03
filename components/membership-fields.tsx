import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  GAME_ROLES,
  MEMBER_TYPES,
  type GameRole,
  type RosterType,
} from "@/lib/teams/schemas";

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
        <Label htmlFor={roleId}>Rol de juego</Label>
        <Select
          id={roleId}
          name="rol_juego"
          defaultValue={role ?? ""}
          aria-describedby={`${roleId}-ayuda`}
        >
          <option value="">Elige un rol</option>
          {Object.entries(GAME_ROLES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <p id={`${roleId}-ayuda`} className="text-xs text-muted-foreground">
          Opcional para staff.
        </p>
      </div>
    </div>
  );
}
