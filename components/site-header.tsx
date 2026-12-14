import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { MainNav, MobileNav } from "@/components/main-nav";
import { MatchStrip } from "@/components/match-strip";
import { SessionMenu } from "@/components/session-menu";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { site } from "@/lib/site-content";

/**
 * Encabezado de todas las páginas, con la barra de partidos debajo.
 * checkRiot: false si la página ya comprueba la cuenta de Riot.
 */
export function SiteHeader({ checkRiot = true }: { checkRiot?: boolean }) {
  return (
    <>
      <header className="border-b bg-background">
        <nav
          aria-label="Principal"
          className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-5 py-2 sm:px-8 lg:gap-x-7"
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-md font-bold tracking-wider"
          >
            {/* El logo es blanco: en tema claro se invierte. */}
            <Image
              src="/images/logo.png"
              width={1797}
              height={971}
              alt=""
              priority
              className="h-[22px] w-auto invert dark:invert-0"
            />
            <span>{site.shortName}</span>
          </Link>
          <div className="flex-1">
            <MainNav />
          </div>
          <div className="flex items-center gap-2">
            {/* En pantallas angostas va dentro del menú principal. */}
            <div className="hidden lg:block">
              <ThemeSwitcher />
            </div>
            <Suspense>
              <SessionMenu checkRiot={checkRiot} />
            </Suspense>
          </div>
          {/* Fuera del grupo de la derecha: su lista ocupa un renglón propio. */}
          <MobileNav />
        </nav>
      </header>
      <Suspense>
        <MatchStrip />
      </Suspense>
    </>
  );
}
