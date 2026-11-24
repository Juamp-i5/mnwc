import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SiteImage } from "@/components/site-image";
import { Button } from "@/components/ui/button";
import { home } from "@/lib/site-content";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-5xl gap-16 px-5 py-12">
        <section className="grid items-center gap-8 md:grid-cols-2">
          <div className="grid justify-items-start gap-4">
            <h1 className="text-balance text-4xl font-bold">{home.title}</h1>
            <p className="text-lg text-muted-foreground">{home.text}</p>
            <Button asChild size="lg">
              <Link href="/perfil">Empezar</Link>
            </Button>
          </div>
          <SiteImage
            {...home.image}
            preload
            sizes="(min-width: 768px) 50vw, 100vw"
            className="h-auto w-full rounded-xl"
          />
        </section>
        <section className="grid gap-8 md:grid-cols-2">
          {home.features.map(({ title, text, href, image }) => (
            <article key={title} className="grid content-start gap-3">
              <SiteImage
                {...image}
                sizes="(min-width: 768px) 50vw, 100vw"
                className="h-auto w-full rounded-xl"
              />
              <h2 className="text-xl font-semibold">
                {href ? (
                  <Link href={href} className="underline underline-offset-4">
                    {title}
                  </Link>
                ) : (
                  title
                )}
              </h2>
              <p className="text-muted-foreground">{text}</p>
            </article>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
