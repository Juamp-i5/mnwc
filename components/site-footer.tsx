import Link from "next/link";
import { riotNotice, site } from "@/lib/site-content";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t">
      <div className="mx-auto grid max-w-7xl gap-3 px-5 py-8 text-sm text-muted-foreground sm:px-8">
        <p className="flex flex-wrap justify-between gap-x-6 gap-y-2">
          <span>
            {site.name}. {site.description}
          </span>
          <Link href="/soporte" className="text-foreground underline-offset-4 hover:underline">
            Soporte y sugerencias
          </Link>
        </p>
        <p className="max-w-[110ch] text-xs">{riotNotice.translation}</p>
        <p lang="en" className="max-w-[110ch] text-xs">
          {riotNotice.original}
        </p>
      </div>
    </footer>
  );
}
