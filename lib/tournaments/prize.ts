import { imagePath, isImagePath, validateImage } from "@/lib/images";

// Igual que el bucket privado comprobantes y pagos_premios_comprobante_ck.
export const PROOF_BUCKET = "comprobantes";
const MAX_BYTES = 5_242_880;
export const PROOF_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

export function validateProof(file: { type: string; size: number }) {
  return validateImage(file, MAX_BYTES, PROOF_TYPES);
}

/** En la carpeta del pago. */
export function proofPath(paymentId: number, type: string, uuid: string) {
  return imagePath(paymentId, type, uuid);
}

export function isProofPath(paymentId: number, path: string) {
  return isImagePath(paymentId, path, PROOF_TYPES);
}

const STATES = {
  pendiente: "Por pagar",
  pagado: "Pagado; falta verificar",
  verificado: "Pagado y verificado",
  anulado: "Anulado",
} as const;

export type PrizeState = keyof typeof STATES;

export function describePrizeState(state: PrizeState): string {
  return STATES[state];
}
