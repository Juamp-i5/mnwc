// Lo que muestra el banner del perfil público.
import { type GameRole, type RosterType } from "@/lib/teams/schemas";
import { type TransferRole } from "@/lib/transfers/options";

/** Años cumplidos el día `today`; las dos fechas en formato AAAA-MM-DD. */
export function ageOn(birthDate: string, today: string): number {
  const [birthYear, birthDay] = [Number(birthDate.slice(0, 4)), birthDate.slice(5)];
  const [year, day] = [Number(today.slice(0, 4)), today.slice(5)];
  // "MM-DD" se compara como texto; el 29 de febrero cumple al pasar el 28.
  return year - birthYear - (day < birthDay ? 1 : 0);
}

const BIRTH_DATE = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  // La fecha no tiene hora: en UTC no cambia de día.
  timeZone: "UTC",
});

/** "20 may 2008", como las fechas cortas del sitio. */
export function formatBirthDate(date: string): string {
  return BIRTH_DATE.format(new Date(`${date}T00:00:00Z`)).replaceAll(".", "");
}

/**
 * Supuesto mientras el jugador no lo elija: el primer equipo donde juega
 * (titular o suplente) o, si no juega en ninguno, el primero al que entró.
 * `teams` va en el orden en que entró.
 */
export function mainTeam<T extends { type: RosterType }>(teams: T[]): T | null {
  return (
    teams.find(({ type }) => type === "titular" || type === "suplente") ??
    teams[0] ??
    null
  );
}

/** El primero de su ficha de fichajes o, sin ficha, el de su equipo principal. */
export function mainRole(
  roles: TransferRole[],
  team: { role: GameRole | null } | null,
): TransferRole | null {
  return roles[0] ?? team?.role ?? null;
}
