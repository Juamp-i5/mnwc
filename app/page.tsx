import { Suspense } from "react";
import { FeaturedTournament } from "@/components/home/featured-tournament";
import { HowItWorks } from "@/components/home/how-it-works";
import { LookingForTeam } from "@/components/home/looking-for-team";
import { OpenScrims } from "@/components/home/open-scrims";
import { TopTeams } from "@/components/home/top-teams";
import { WelcomePanel } from "@/components/home/welcome-panel";
import {
  BlockSkeleton,
  HeadingBone,
  RowListSkeleton,
  TableSkeleton,
} from "@/components/page-skeletons";
import { SiteHeader } from "@/components/site-header";
import { Deferred } from "@/components/ui/skeleton";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-12 px-5 pb-16 pt-8 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          <Deferred fallback={<BlockSkeleton className="lg:col-span-2" />}>
            <FeaturedTournament />
          </Deferred>
          <Deferred fallback={<BlockSkeleton />}>
            <WelcomePanel />
          </Deferred>
        </div>
        <HowItWorks />
        {/* Cada lista mide lo que trae: una vacía no se estira junto a la otra. */}
        <div className="grid items-start gap-x-6 gap-y-12 lg:grid-cols-3">
          <Deferred
            fallback={
              <div className="grid gap-4 lg:col-span-2">
                <HeadingBone />
                <TableSkeleton columns={5} rows={5} media />
              </div>
            }
          >
            <OpenScrims />
          </Deferred>
          <Deferred
            fallback={
              <div className="grid gap-4">
                <HeadingBone />
                <RowListSkeleton rows={5} lines={1} media />
              </div>
            }
          >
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
