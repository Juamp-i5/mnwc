import { imagePath, IMAGE_TYPES, isImagePath, validateImage } from "@/lib/images";

// Igual que el bucket portadas y torneos_portada_ruta_ck.
export const COVER_BUCKET = "portadas";
export const COVER_MAX_BYTES = 2 * 1_048_576;

export const COVER_TYPES = IMAGE_TYPES;

/** Devuelve el motivo si el archivo no sirve. */
export function validateCover(file: { type: string; size: number }) {
  return validateImage(file, COVER_MAX_BYTES);
}

export function coverPath(tournamentId: number, type: string, uuid: string) {
  return imagePath(tournamentId, type, uuid);
}

export function isCoverPath(tournamentId: number, path: string) {
  return isImagePath(tournamentId, path);
}
