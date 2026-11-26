// Imágenes que suben los usuarios a Storage: logos y capturas. Igual que los
// allowed_mime_types de sus buckets.

const EXTENSIONS = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

export const IMAGE_TYPES = [...EXTENSIONS.keys()];

/** Devuelve el motivo si el archivo no sirve. */
export function validateImage(file: { type: string; size: number }, maxBytes: number) {
  if (!EXTENSIONS.has(file.type)) return "Usa una imagen PNG, JPEG o WebP.";
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > maxBytes) {
    return `La imagen debe pesar ${maxBytes / 1_048_576} MB o menos.`;
  }
}

/** Un nombre nuevo en cada subida, para no servir el anterior desde caché. */
export function imagePath(folder: number, type: string, uuid: string) {
  return `${folder}/${uuid}.${EXTENSIONS.get(type)}`;
}

export function isImagePath(folder: number, path: string) {
  const [first, file, ...rest] = path.split("/");
  return (
    first === String(folder) &&
    rest.length === 0 &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|webp)$/.test(file ?? "")
  );
}
