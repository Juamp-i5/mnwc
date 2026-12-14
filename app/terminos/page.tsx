import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SiteHeader } from "@/components/site-header";
import { site, terms } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Términos",
  description: `Las reglas para usar ${site.name}: edad mínima y premios.`,
};

export default function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <PageHeading title="Términos" description={terms.intro} />
        {terms.sections.map(({ title, text }) => (
          <section key={title} className="grid max-w-[65ch] gap-2">
            <h2 className="text-xl font-semibold">{title}</h2>
            <p>{text}</p>
          </section>
        ))}
      </main>
    </>
  );
}
