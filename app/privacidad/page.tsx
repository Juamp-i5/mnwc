import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/page-heading";
import { SiteHeader } from "@/components/site-header";
import { privacy, site } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Aviso de privacidad",
  description: `Qué datos usa ${site.name}, para qué y cómo ejercer tus derechos.`,
};

export default function PrivacyPage() {
  // Sin responsable definido no hay aviso que publicar (lib/site-content.ts).
  if (!privacy) notFound();
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <PageHeading title="Aviso de privacidad" description={privacy.intro} />
        {privacy.sections.map(({ title, paragraphs = [], items = [] }) => (
          <section key={title} className="grid max-w-[65ch] gap-2">
            <h2 className="text-xl font-semibold">{title}</h2>
            {items.length > 0 && (
              <ul className="grid list-disc gap-1 pl-5">
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </section>
        ))}
        <p className="text-sm text-muted-foreground">Última actualización: {privacy.updated}.</p>
      </main>
    </>
  );
}
