import Link from "next/link";
import { Suspense } from "react";
import { SessionMenu } from "@/components/session-menu";
import { ThemeSwitcher } from "@/components/theme-switcher";

export function SiteHeader() {
  return (
    <header className="border-b border-b-foreground/10">
      <nav
        aria-label="Principal"
        className="mx-auto flex min-h-16 max-w-5xl flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
      >
        <Link href="/" className="font-semibold">
          Mythical Northwest Carnaval
        </Link>
        <div className="flex items-center gap-2">
          <ThemeSwitcher />
          <Suspense>
            <SessionMenu />
          </Suspense>
        </div>
      </nav>
    </header>
  );
}
