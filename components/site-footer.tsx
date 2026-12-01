import { riotNotice, site } from "@/lib/site-content";

export function SiteFooter() {
  return (
    <footer className="mx-auto grid max-w-6xl gap-3 border-t px-5 py-8 text-sm text-muted-foreground">
      <p className="flex items-center gap-3">
        <span aria-hidden className="emblema w-7 text-feria-bermellon" />
        <span>
          {site.name}. {site.description}
        </span>
      </p>
      <p className="max-w-[110ch] text-xs">{riotNotice.translation}</p>
      <p lang="en" className="max-w-[110ch] text-xs">
        {riotNotice.original}
      </p>
    </footer>
  );
}
