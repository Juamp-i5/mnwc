// Archivos que suben los usuarios a Storage: logos, fotos de perfil, capturas
// y comprobantes.
// Cada uso dice qué tipos acepta, igual que el allowed_mime_types de su bucket.

const EXTENSIONS = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["application/pdf", "pdf"],
]);

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

const NAMES: Record<string, string> = {
  "image/png": "PNG",
  "image/jpeg": "JPEG",
  "image/webp": "WebP",
  "application/pdf": "PDF",
};

function list(types: string[]) {
  const names = types.map((type) => NAMES[type]);
  return `${names.slice(0, -1).join(", ")} o ${names.at(-1)}`;
}

/** Devuelve el motivo si el archivo no sirve. */
export function validateImage(
  file: { type: string; size: number },
  maxBytes: number,
  types: string[] = IMAGE_TYPES,
) {
  if (!types.includes(file.type)) {
    return `Usa ${types.every((type) => type.startsWith("image/")) ? "una imagen " : "un archivo "}${list(types)}.`;
  }
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > maxBytes) {
    return `El archivo debe pesar ${maxBytes / 1_048_576} MB o menos.`;
  }
}

/** Un nombre nuevo en cada subida, para no servir el anterior desde caché. */
export function imagePath(folder: number | string, type: string, uuid: string) {
  return `${folder}/${uuid}.${EXTENSIONS.get(type)}`;
}

export function isImagePath(
  folder: number | string,
  path: string,
  types: string[] = IMAGE_TYPES,
) {
  const [first, file, ...rest] = path.split("/");
  const extensions = types.map((type) => EXTENSIONS.get(type)).join("|");
  return (
    first === String(folder) &&
    rest.length === 0 &&
    new RegExp(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(${extensions})$`).test(file ?? "")
  );
}
