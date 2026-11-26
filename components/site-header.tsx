import Link from "next/link";
import { Suspense } from "react";
import { SessionMenu } from "@/components/session-menu";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import { site } from "@/lib/site-content";

/** checkRiot: false si la página ya comprueba la cuenta de Riot. */
export function SiteHeader({ checkRiot = true }: { checkRiot?: boolean }) {
  return (
    <header className="border-b border-b-foreground/10">
      <nav
        aria-label="Principal"
        className="mx-auto flex min-h-16 max-w-5xl flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
      >
        <Link href="/" className="font-semibold">
          {site.name}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="ghost">
            <Link href="/torneos">Torneos</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/scrims">Scrims</Link>
          </Button>
          <ThemeSwitcher />
          <Suspense>
            <SessionMenu checkRiot={checkRiot} />
          </Suspense>
        </div>
      </nav>
    </header>
  );
}
