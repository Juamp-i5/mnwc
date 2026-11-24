const MAX_LENGTH = 50;
const FALLBACK = "equipo";

/** Rutas propias bajo /equipos que un equipo no puede ocupar. */
export const RESERVED_SLUGS = ["crear"];

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Convierte el nombre en un slug que cumple equipos_slug_ck. */
export function slugify(name: string, suffix?: string): string {
  const base = name
    .normalize("NFD")
    .toLowerCase()
    // Quita los acentos que NFD separó y cambia lo demás por guiones.
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const needsPrefix = base.length < 3 || RESERVED_SLUGS.includes(base);
  const slug = needsPrefix ? [FALLBACK, base].filter(Boolean).join("-") : base;

  const ending = suffix ? `-${suffix}` : "";
  const cut = slug.slice(0, MAX_LENGTH - ending.length).replace(/-+$/, "");
  return `${cut}${ending}`;
}
