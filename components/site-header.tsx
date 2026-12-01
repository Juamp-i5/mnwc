import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { SessionMenu } from "@/components/session-menu";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import { site } from "@/lib/site-content";

/**
 * El frontón del puesto. `awning`: la página pone el toldo completo debajo;
 * si no, basta el ribete.
 * checkRiot: false si la página ya comprueba la cuenta de Riot.
 */
export function SiteHeader({
  checkRiot = true,
  awning = false,
}: {
  checkRiot?: boolean;
  awning?: boolean;
}) {
  return (
    // El frontón es de noche también de día: "dark" fija sus tokens.
    <header className="dark bg-feria-tablero text-foreground">
      <nav
        aria-label="Principal"
        className="mx-auto flex min-h-[4.5rem] max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 text-sm"
      >
        {/* El logotipo va pegado como cartel en el frontón. */}
        <Link
          href="/"
          className="-rotate-[1.5deg] rounded-sm shadow-[0_3px_8px_-2px_rgb(0_0_0/0.6)] transition-transform duration-200 ease-out hover:rotate-0"
        >
          <Image
            src="/images/identidad.png"
            width={450}
            height={150}
            alt={site.name}
            priority
            className="h-20 w-auto rounded-sm"
          />
        </Link>
        <div className="flex flex-wrap items-center gap-1">
          <Button asChild size="sm" variant="ghost">
            <Link href="/torneos">Torneos</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/scrims">Scrims</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/ranking">Ranking</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/fichajes">Fichajes</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/duo">Duo</Link>
          </Button>
          <ThemeSwitcher />
          <Suspense>
            <SessionMenu checkRiot={checkRiot} />
          </Suspense>
        </div>
      </nav>
      {!awning && <div aria-hidden className="ribete" />}
    </header>
  );
}
