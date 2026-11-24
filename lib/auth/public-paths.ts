import { RESERVED_SLUGS, SLUG_PATTERN } from "@/lib/slug";

/** Rutas que se ven sin sesión; las demás llevan a login. */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/" || pathname === "/torneos") return true;
  if (pathname.startsWith("/auth/")) return true;

  const [, section, slug, ...rest] = pathname.split("/");
  return (
    (section === "equipos" || section === "torneos") &&
    rest.length === 0 &&
    slug !== undefined &&
    SLUG_PATTERN.test(slug) &&
    !RESERVED_SLUGS.includes(slug)
  );
}
