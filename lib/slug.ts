const MAX_LENGTH = 50;
const MAX_ATTEMPTS = 3;

/** Rutas propias que el slug de un equipo o torneo no puede ocupar. */
export const RESERVED_SLUGS = ["crear"];

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Id numérico en la URL: solo dígitos, sin ceros a la izquierda. */
export const ID_PATTERN = /^[1-9]\d{0,15}$/;

/** Cumple equipos_slug_ck y torneos_slug_ck; fallback va si el nombre no basta. */
export function slugify(
  name: string,
  fallback: string,
  suffix?: string,
): string {
  const base = name
    .normalize("NFD")
    .toLowerCase()
    // Quita los acentos que NFD separó y cambia lo demás por guiones.
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const needsPrefix = base.length < 3 || RESERVED_SLUGS.includes(base);
  const slug = needsPrefix ? [fallback, base].filter(Boolean).join("-") : base;

  const ending = suffix ? `-${suffix}` : "";
  const cut = slug.slice(0, MAX_LENGTH - ending.length).replace(/-+$/, "");
  return `${cut}${ending}`;
}

type InsertError = { code: string; message: string };

/** Inserta con el slug del nombre y, si está ocupado, con un sufijo. */
export async function insertWithSlug<E extends InsertError>(
  name: string,
  { fallback, constraint }: { fallback: string; constraint: string },
  insert: (slug: string) => PromiseLike<{ error: E | null }>,
) {
  let slug = slugify(name, fallback);
  for (let attempt = 1; ; attempt++) {
    const { error } = await insert(slug);
    // Dos nombres distintos pueden dar el mismo slug.
    const isTaken = error?.message.includes(constraint);
    if (!isTaken || attempt === MAX_ATTEMPTS) return { slug, error };
    slug = slugify(name, fallback, crypto.randomUUID().slice(0, 4));
  }
}
