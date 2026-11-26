import { imagePath, IMAGE_TYPES, isImagePath, validateImage } from "@/lib/images";

// Igual que el bucket privado capturas y reportes_partido_captura_ck.
export const CAPTURE_BUCKET = "capturas";
const MAX_BYTES = 2_097_152;

export const CAPTURE_TYPES = IMAGE_TYPES;

export function validateCapture(file: { type: string; size: number }) {
  return validateImage(file, MAX_BYTES);
}

/** En la carpeta del partido. */
export function capturePath(matchId: number, type: string, uuid: string) {
  return imagePath(matchId, type, uuid);
}

export function isCapturePath(matchId: number, path: string) {
  return isImagePath(matchId, path);
}
