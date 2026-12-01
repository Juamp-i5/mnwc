import { imagePath, IMAGE_TYPES, isImagePath, validateImage } from "@/lib/images";

// Igual que el bucket logos y equipos_logo_ruta_ck.
export const LOGO_BUCKET = "logos";
export const LOGO_MAX_BYTES = 1_048_576;

export const LOGO_TYPES = IMAGE_TYPES;

/** Devuelve el motivo si el archivo no sirve. */
export function validateLogo(file: { type: string; size: number }) {
  return validateImage(file, LOGO_MAX_BYTES);
}

export function logoPath(teamId: number, type: string, uuid: string) {
  return imagePath(teamId, type, uuid);
}

export function isLogoPath(teamId: number, path: string) {
  return isImagePath(teamId, path);
}
