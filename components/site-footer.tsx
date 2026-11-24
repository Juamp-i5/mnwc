import { site } from "@/lib/site-content";

export function SiteFooter() {
  return (
    <footer className="mx-auto max-w-5xl border-t px-5 py-8 text-sm text-muted-foreground">
      {site.name}. {site.description}
    </footer>
  );
}
