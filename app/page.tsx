import { Suspense } from "react";
import { FeaturedTournament } from "@/components/home/featured-tournament";
import { LookingForTeam } from "@/components/home/looking-for-team";
import { OpenScrims } from "@/components/home/open-scrims";
import { TopTeams } from "@/components/home/top-teams";
import { WelcomePanel } from "@/components/home/welcome-panel";
import { BlockSkeleton } from "@/components/page-skeletons";
import { SiteHeader } from "@/components/site-header";
import { Deferred } from "@/components/ui/skeleton";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          <Deferred fallback={<BlockSkeleton className="lg:col-span-2" />}>
            <FeaturedTournament />
          </Deferred>
          <Deferred fallback={<BlockSkeleton />}>
            <WelcomePanel />
          </Deferred>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Deferred fallback={<BlockSkeleton className="lg:col-span-2" />}>
            <OpenScrims />
          </Deferred>
          <Deferred fallback={<BlockSkeleton />}>
            <TopTeams />
          </Deferred>
        </div>
        <Suspense>
          <LookingForTeam />
        </Suspense>
      </main>
    </>
  );
}
