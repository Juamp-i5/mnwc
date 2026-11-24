/**
 * Devuelve `next` como ruta relativa solo si apunta al mismo origen.
 * Cualquier otro destino se descarta para evitar redirecciones abiertas.
 */
export function getSafeRedirectPath(
  next: FormDataEntryValue | null,
  origin: string,
  fallback = "/",
): string {
  if (typeof next !== "string" || !next) return fallback;

  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return fallback;
  }

  if (url.origin !== origin) return fallback;

  // "/.//otro.com" conserva el origen, pero su ruta queda como "//otro.com",
  // que el navegador interpreta como otro sitio.
  if (url.pathname.startsWith("//")) return fallback;

  return `${url.pathname}${url.search}${url.hash}`;
}
