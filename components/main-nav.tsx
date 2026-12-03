"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Inicio" },
  { href: "/torneos", label: "Torneos" },
  { href: "/scrims", label: "Scrims" },
  { href: "/equipos", label: "Equipos" },
  { href: "/fichajes", label: "Fichajes" },
  { href: "/duo", label: "Duo" },
  { href: "/ranking", label: "Ranking" },
  { href: "/soloq", label: "SoloQ" },
];

function isCurrent(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <ul className="flex flex-wrap gap-0.5 text-sm">
      {LINKS.map(({ href, label }) => {
        const current = pathname !== null && isCurrent(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center rounded-md px-3 font-medium transition-colors",
                current
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function CurrentNav() {
  return <NavLinks pathname={usePathname()} />;
}

/**
 * Menú principal; marca la sección en la que estás. La ruta se conoce al
 * pedir la página, así que mientras tanto se dibuja sin marca.
 */
export function MainNav() {
  return (
    <Suspense fallback={<NavLinks pathname={null} />}>
      <CurrentNav />
    </Suspense>
  );
}
