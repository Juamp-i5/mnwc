import { USERNAME_PATTERN } from "@/lib/profile/username";
import { ID_PATTERN, RESERVED_SLUGS, SLUG_PATTERN } from "@/lib/slug";

/** Rutas que se ven sin sesión; las demás llevan a login. */
export function isPublicPath(pathname: string): boolean {
  // /riot.txt: Riot lo lee para verificar que el sitio es nuestro.
  const pages = [
    "/",
    "/torneos",
    "/scrims",
    "/ranking",
    "/soloq",
    "/salon-de-la-fama",
    "/fichajes",
    "/duo",
    "/terminos",
    "/privacidad",
    "/riot.txt",
  ];
  if (pages.includes(pathname)) return true;
  if (pathname.startsWith("/auth/")) return true;

  const [, section, slug, ...rest] = pathname.split("/");
  // El perfil público: /jugadores/<nombre de usuario>.
  if (section === "jugadores") {
    return rest.length === 0 && USERNAME_PATTERN.test(slug ?? "");
  }
  if (section === "scrims") {
    return rest.length === 0 && ID_PATTERN.test(slug ?? "");
  }
  // La página de un partido: /torneos/<slug>/partidos/<id>.
  const isMatch =
    section === "torneos" &&
    rest.length === 2 &&
    rest[0] === "partidos" &&
    ID_PATTERN.test(rest[1]);
  return (
    (section === "equipos" || section === "torneos") &&
    (rest.length === 0 || isMatch) &&
    slug !== undefined &&
    SLUG_PATTERN.test(slug) &&
    !RESERVED_SLUGS.includes(slug)
  );
}
