// Igual que el bucket logos y equipos_logo_ruta_ck.
export const LOGO_BUCKET = "logos";
const MAX_BYTES = 1_048_576;

const EXTENSIONS = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

export const LOGO_TYPES = [...EXTENSIONS.keys()];

/** Devuelve el motivo si el archivo no sirve. */
export function validateLogo(file: { type: string; size: number }) {
  if (!EXTENSIONS.has(file.type)) return "Usa una imagen PNG, JPEG o WebP.";
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > MAX_BYTES) return "La imagen debe pesar 1 MB o menos.";
}

export function logoPath(teamId: number, type: string, uuid: string) {
  return `${teamId}/${uuid}.${EXTENSIONS.get(type)}`;
}

export function isLogoPath(teamId: number, path: string) {
  const [folder, file, ...rest] = path.split("/");
  return (
    folder === String(teamId) &&
    rest.length === 0 &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|webp)$/.test(
      file ?? "",
    )
  );
}
