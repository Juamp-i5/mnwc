import { type MemberType } from "@/lib/teams/schemas";

// Los que devuelve revisar_inscripcion.
const PROBLEMS = {
  sin_cuenta: "no tiene cuenta de Riot vinculada en el servidor del torneo",
  ya_inscrito: "ya está inscrito con otro equipo",
  sin_rango: "su cuenta no está clasificada en SoloQ",
  rango_bajo: "su rango es menor que el mínimo",
  rango_alto: "su rango es mayor que el máximo",
} as const;

export type Problem = keyof typeof PROBLEMS;

/** Titulares que exige un torneo. */
export const STARTERS = 5;

type Candidate = { type: MemberType; problem: Problem | null };

export function describeProblem(problem: Problem): string {
  return PROBLEMS[problem];
}

/** Titulares que faltan para poder inscribirse; la base lo comprueba. */
export function missingStarters(candidates: Candidate[]): number {
  const ready = candidates.filter(
    ({ type, problem }) => type === "titular" && problem === null,
  );
  return Math.max(0, STARTERS - ready.length);
}
