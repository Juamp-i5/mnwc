import { SCRIM_ID_PATTERN } from "@/lib/scrims/status";
import { RESERVED_SLUGS, SLUG_PATTERN } from "@/lib/slug";

/** Rutas que se ven sin sesión; las demás llevan a login. */
export function isPublicPath(pathname: string): boolean {
  if (["/", "/torneos", "/scrims"].includes(pathname)) return true;
  if (pathname.startsWith("/auth/")) return true;

  const [, section, slug, ...rest] = pathname.split("/");
  if (section === "scrims") {
    return rest.length === 0 && SCRIM_ID_PATTERN.test(slug ?? "");
  }
  return (
    (section === "equipos" || section === "torneos") &&
    rest.length === 0 &&
    slug !== undefined &&
    SLUG_PATTERN.test(slug) &&
    !RESERVED_SLUGS.includes(slug)
  );
}
