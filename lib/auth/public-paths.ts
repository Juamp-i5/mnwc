import { RESERVED_SLUGS, SLUG_PATTERN } from "@/lib/teams/slug";

/** Rutas que se ven sin sesión; las demás llevan a login. */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/" || pathname.startsWith("/auth/")) return true;

  const [, section, slug, ...rest] = pathname.split("/");
  return (
    section === "equipos" &&
    rest.length === 0 &&
    slug !== undefined &&
    SLUG_PATTERN.test(slug) &&
    !RESERVED_SLUGS.includes(slug)
  );
}
