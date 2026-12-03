import { imagePath, IMAGE_TYPES, isImagePath, validateImage } from "@/lib/images";

// Igual que el bucket avatares y perfiles_avatar_ruta_ck.
export const AVATAR_BUCKET = "avatares";
export const AVATAR_MAX_BYTES = 1_048_576;

export const AVATAR_TYPES = IMAGE_TYPES;

/** Devuelve el motivo si el archivo no sirve. */
export function validateAvatar(file: { type: string; size: number }) {
  return validateImage(file, AVATAR_MAX_BYTES);
}

/** En la carpeta del usuario: solo él puede subir ahí. */
export function avatarPath(userId: string, type: string, uuid: string) {
  return imagePath(userId, type, uuid);
}

export function isAvatarPath(userId: string, path: string) {
  return isImagePath(userId, path);
}
