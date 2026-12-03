// Contratos al fichar: públicos y solo informativos.
import { formatDay } from "@/lib/dates";

/** Lo acordado: hasta qué día (incluido) o cuántos torneos. */
export type ContractPlan = { endsOn: string | null; tournaments: number | null };
/** Más los torneos finalizados que ya jugó con el equipo. */
export type Contract = ContractPlan & { played: number };
/** Igual que contratos_equipos_motivo_ck. */
export type ExitReason = "salio" | "retirado" | "disuelto";

/** Una fila de contratos_con_torneos como contrato, o null si no hay. */
export function toContract(
  row:
    | { termina_el: string | null; torneos: number | null; torneos_jugados: number | null }
    | undefined,
): Contract | null {
  if (!row) return null;
  return { endsOn: row.termina_el, tournaments: row.torneos, played: row.torneos_jugados ?? 0 };
}

export function contractTerms({ endsOn, tournaments }: ContractPlan): string {
  if (endsOn) return `hasta el ${formatDay(endsOn)}`;
  return `por ${tournaments} ${tournaments === 1 ? "torneo" : "torneos"}`;
}

/** Igual que la base al cerrarlo: el último día ya cuenta como cumplido. */
export function isFulfilled(contract: Contract, today: string): boolean {
  if (contract.endsOn) return today >= contract.endsOn;
  return contract.played >= (contract.tournaments ?? 0);
}

/** Corto, para una columna o una línea con la etiqueta «Contrato». */
export function contractStatus(contract: Contract, today: string): string {
  if (isFulfilled(contract, today)) return "Cumplido";
  if (contract.endsOn) return `Hasta el ${formatDay(contract.endsOn)}`;
  return `${contract.played} de ${contract.tournaments} torneos`;
}

const EARLY: Record<ExitReason, string> = {
  salio: "Salió antes de terminar su contrato",
  retirado: "El equipo lo retiró antes de terminar su contrato",
  disuelto: "El equipo se disolvió antes de terminar su contrato",
};

export function describeExit(reason: ExitReason, early: boolean): string {
  return early ? EARLY[reason] : "Cumplió su contrato";
}
