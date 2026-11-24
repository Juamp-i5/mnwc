import { Label } from "@/components/ui/label";
import {
  GAME_ROLES,
  MEMBER_TYPES,
  type GameRole,
  type MemberType,
} from "@/lib/teams/schemas";

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/** El servidor valida que el rol esté presente salvo en staff. */
export function MembershipFields({
  idPrefix = "nuevo",
  type = "titular",
  role,
}: {
  /** Distingue los ids si hay varios en la página. */
  idPrefix?: string;
  type?: MemberType;
  role?: GameRole | null;
}) {
  const typeId = `${idPrefix}-tipo`;
  const roleId = `${idPrefix}-rol`;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid content-start gap-2">
        <Label htmlFor={typeId}>Tipo</Label>
        <select
          id={typeId}
          name="tipo"
          className={SELECT_CLASS}
          defaultValue={type}
        >
          {Object.entries(MEMBER_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor={roleId}>Rol de juego</Label>
        <select
          id={roleId}
          name="rol_juego"
          className={SELECT_CLASS}
          defaultValue={role ?? ""}
          aria-describedby={`${roleId}-ayuda`}
        >
          <option value="">Elige un rol</option>
          {Object.entries(GAME_ROLES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <p id={`${roleId}-ayuda`} className="text-xs text-muted-foreground">
          Opcional para staff.
        </p>
      </div>
    </div>
  );
}
