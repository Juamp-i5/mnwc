"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { ThemeSwitcher } from "@/components/theme-switcher";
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

function NavLinks({
  pathname,
  className,
  onNavigate,
}: {
  pathname: string | null;
  className?: string;
  /** Por ejemplo, cerrar el menú del celular aunque el enlace sea la misma página. */
  onNavigate?: () => void;
}) {
  return (
    <ul className={cn("flex flex-wrap gap-0.5 text-sm", className)}>
      {LINKS.map(({ href, label }) => {
        const current = pathname !== null && isCurrent(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? "page" : undefined}
              onClick={onNavigate}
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
  return <NavLinks pathname={usePathname()} className="hidden lg:flex" />;
}

/**
 * Menú principal; marca la sección en la que estás. La ruta se conoce al
 * pedir la página, así que mientras tanto se dibuja sin marca. En pantallas
 * angostas va en MobileNav.
 */
export function MainNav() {
  return (
    <Suspense fallback={<NavLinks pathname={null} className="hidden lg:flex" />}>
      <CurrentNav />
    </Suspense>
  );
}

function MobileMenu() {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Se cierra solo al cambiar de página (también con «Atrás»).
  const open = openOn === pathname;

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // El menú de tema se abre fuera del panel: su Escape solo lo cierra a él.
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) return;
      setOpenOn(null);
      buttonRef.current?.focus();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpenOn(open ? null : pathname)}
        className="inline-flex size-10 items-center justify-center rounded-md border transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        <span className="sr-only">Menú principal</span>
      </button>
      {open && (
        <div ref={panelRef} id={id} className="order-last basis-full border-t pt-2 lg:hidden">
          <NavLinks
            pathname={pathname}
            className="grid grid-cols-2 gap-1 text-base"
            onNavigate={() => setOpenOn(null)}
          />
          <div className="mt-2 flex items-center gap-2 border-t pt-2 text-sm text-muted-foreground">
            <ThemeSwitcher />
            Tema
          </div>
        </div>
      )}
    </>
  );
}

/** El botón «Menú» y su lista, solo en pantallas angostas. */
export function MobileNav() {
  return (
    <Suspense>
      <MobileMenu />
    </Suspense>
  );
}
