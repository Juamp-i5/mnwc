import Link from "next/link";
import { Suspense } from "react";
import { Awning } from "@/components/fairground/awning";
import { Counter, CounterActions } from "@/components/fairground/counter";
import { PrizeWall, PrizeWallFrame } from "@/components/fairground/prize-wall";
import { RulesBoard } from "@/components/fairground/rules-board";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { home } from "@/lib/site-content";

export default function HomePage() {
  const { motto, scrims } = home;

  return (
    <>
      <SiteHeader awning />
      <main>
        {/* En celular el mostrador sube antes de la pared para que la acción quede a la vista. */}
        <section aria-labelledby="lema" className="relative flex flex-col">
          <Awning />
          {/* La luz de los foquitos cae sobre el puesto. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-16 h-[32rem] bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgb(242_169_59/0.09),transparent)]"
          />
          <div className="relative max-lg:contents lg:mx-auto lg:grid lg:w-full lg:max-w-6xl lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14 lg:px-5 lg:pb-12 lg:pt-6">
            <div className="relative grid content-start gap-5 max-lg:order-1 max-lg:px-5 max-lg:pb-8 max-lg:pt-6 lg:gap-6 lg:pt-6">
              <h1 id="lema" className="rotulo leading-[0.95]">
                <span className="block text-[clamp(1.75rem,3.4vw,2.75rem)]">
                  {motto.before}
                </span>
                <span className="block text-[clamp(3.5rem,9vw,6rem)] leading-[0.9]">
                  {motto.main}
                </span>
                <span className="block text-[clamp(1.75rem,3.4vw,2.75rem)]">
                  {motto.after}
                </span>
              </h1>
              <p className="max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
                {home.text}
              </p>
              <Link
                href="/torneos"
                className="justify-self-start font-semibold underline decoration-feria-bermellon decoration-2 hover:decoration-current"
              >
                Ver todos los torneos
              </Link>
            </div>
            <div className="max-lg:order-3 max-lg:mx-5 max-lg:my-10">
              <Suspense fallback={<PrizeWallFrame loading />}>
                <PrizeWall />
              </Suspense>
            </div>
          </div>
          <div className="max-lg:order-2">
            <Counter>
              <Suspense fallback={<span className="min-h-11" />}>
                <CounterActions />
              </Suspense>
            </Counter>
          </div>
        </section>

        <RulesBoard />

        <section
          aria-labelledby="scrims"
          className="mx-auto max-w-6xl px-5 pb-20 pt-4"
        >
          {/* Un puestito propio, con su toldo chico. */}
          <div className="bg-card shadow-[0_16px_32px_-18px_rgb(0_0_0/0.7)]">
            <div
              aria-hidden
              className="toldo [--alto:1.5rem] [--feston:0.875rem] [--franja:1.75rem]"
            />
            <div className="flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8">
              <div className="grid max-w-[60ch] gap-2">
                <h2 id="scrims" className="font-display text-2xl uppercase">
                  {scrims.title}
                </h2>
                <p className="text-muted-foreground">{scrims.text}</p>
              </div>
              <Button asChild size="lg" variant="outline">
                <Link href="/scrims">{scrims.action}</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
