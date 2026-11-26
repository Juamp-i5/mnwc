import { isStartable, type Format } from "@/lib/tournaments/options";

const FIXED_STATUS = {
  borrador: "Borrador",
  en_curso: "En curso",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
} as const;

export type TournamentState = keyof typeof FIXED_STATUS | "publicado";

type Tournament = { state: TournamentState; opensAt: string; closesAt: string };

/** Si se puede inscribir un equipo; falta comprobar el cupo. */
export function isOpen(
  { state, opensAt, closesAt }: Tournament,
  now: Date,
): boolean {
  return (
    state === "publicado" && now >= new Date(opensAt) && now < new Date(closesAt)
  );
}

/** "Inscripciones abiertas" no se guarda: depende de la fecha. */
export function describeStatus(
  { state, opensAt, closesAt }: Tournament,
  now: Date,
): string {
  if (state !== "publicado") return FIXED_STATUS[state];
  if (now < new Date(opensAt)) return "Inscripciones próximamente";
  if (now < new Date(closesAt)) return "Inscripciones abiertas";
  return "Inscripciones cerradas";
}

export function isEditable(state: TournamentState): boolean {
  return state === "borrador" || state === "publicado";
}

export function isCancelable(state: TournamentState): boolean {
  return isEditable(state) || state === "en_curso";
}

/**
 * Por qué todavía no se puede iniciar el torneo; null si ya se puede. La base
 * lo vuelve a comprobar en iniciar_torneo.
 */
export function startBlocker(
  {
    state,
    closesAt,
    registered,
    minimum,
    format,
  }: {
    state: TournamentState;
    closesAt: string;
    registered: number;
    minimum: number;
    format: Format;
  },
  now: Date,
): string | null {
  if (state !== "publicado") return "El torneo no está publicado.";
  if (now < new Date(closesAt)) return "Las inscripciones siguen abiertas.";
  if (registered < minimum) {
    return `Faltan equipos: hay ${registered} de un mínimo de ${minimum}.`;
  }
  // Los demás formatos llegan con sus generadores.
  if (!isStartable(format)) {
    return "Este formato todavía no se puede iniciar.";
  }
  return null;
}
