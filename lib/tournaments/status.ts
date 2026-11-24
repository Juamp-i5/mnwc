const FIXED_STATUS = {
  borrador: "Borrador",
  en_curso: "En curso",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
} as const;

export type TournamentState = keyof typeof FIXED_STATUS | "publicado";

type Tournament = { state: TournamentState; opensAt: string; closesAt: string };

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
