import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/ranking", label: "Equipos" },
  { href: "/soloq", label: "SoloQ" },
] as const;

/**
 * Ranking de equipos y ladder de SoloQ: un solo «Ranking» en el menú principal
 * y estas pestañas para cambiar entre los dos. Mismo estilo que las secciones
 * del equipo.
 */
export function RankingTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav aria-label="Ranking" className="flex gap-1 border-b text-sm font-medium">
      {TABS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={current === href ? "page" : undefined}
          className={cn(
            "-mb-px flex min-h-11 items-center border-b-2 px-3 transition-colors",
            current === href
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
