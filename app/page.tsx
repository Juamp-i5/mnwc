import { Suspense } from "react";
import { FeaturedTournament } from "@/components/home/featured-tournament";
import { LookingForTeam } from "@/components/home/looking-for-team";
import { OpenScrims } from "@/components/home/open-scrims";
import { TopTeams } from "@/components/home/top-teams";
import { WelcomePanel } from "@/components/home/welcome-panel";
import { SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";

/** Lo que ocupa un bloque mientras carga, para que la página no salte. */
function Placeholder({ className }: { className?: string }) {
  return <Card aria-hidden className={`min-h-48 animate-pulse ${className ?? ""}`} />;
}

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          <Suspense fallback={<Placeholder className="lg:col-span-2" />}>
            <FeaturedTournament />
          </Suspense>
          <Suspense fallback={<Placeholder />}>
            <WelcomePanel />
          </Suspense>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Suspense fallback={<Placeholder className="lg:col-span-2" />}>
            <OpenScrims />
          </Suspense>
          <Suspense fallback={<Placeholder />}>
            <TopTeams />
          </Suspense>
        </div>
        <Suspense>
          <LookingForTeam />
        </Suspense>
      </main>
    </>
  );
}
