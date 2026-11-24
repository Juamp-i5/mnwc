import { Label } from "@/components/ui/label";
import { GAME_ROLES, MEMBER_TYPES } from "@/lib/teams/schemas";

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/** El servidor valida que el rol esté presente salvo en staff. */
export function MembershipFields() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid content-start gap-2">
        <Label htmlFor="tipo">Tipo</Label>
        <select id="tipo" name="tipo" className={SELECT_CLASS}>
          {Object.entries(MEMBER_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor="rol_juego">Rol de juego</Label>
        <select
          id="rol_juego"
          name="rol_juego"
          className={SELECT_CLASS}
          aria-describedby="rol_juego_ayuda"
        >
          <option value="">Elige un rol</option>
          {Object.entries(GAME_ROLES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <p id="rol_juego_ayuda" className="text-xs text-muted-foreground">
          Opcional para staff.
        </p>
      </div>
    </div>
  );
}
