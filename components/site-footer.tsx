import { riotNotice, site } from "@/lib/site-content";

export function SiteFooter() {
  return (
    <footer className="mx-auto grid max-w-5xl gap-3 border-t px-5 py-8 text-sm text-muted-foreground">
      <p>
        {site.name}. {site.description}
      </p>
      <p className="text-xs">{riotNotice.translation}</p>
      <p lang="en" className="text-xs">
        {riotNotice.original}
      </p>
    </footer>
  );
}
