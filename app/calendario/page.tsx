import type { Metadata } from "next";
import Link from "next/link";
import { WeekNav } from "@/components/calendar/week-nav";
import { MyAvailability } from "@/components/calendar/my-availability";
import { WeekView } from "@/components/calendar/week-view";
import { SiteHeader } from "@/components/site-header";
import { requireProfile } from "@/lib/auth/session";
import {
  getAvailability,
  getCalendarItems,
  type CalendarItem,
} from "@/lib/calendar/queries";
import { parseWeek, weekDays, weekRange } from "@/lib/calendar/week";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getMyTeams } from "@/lib/teams/queries";
import { SectionSkeleton, WeekSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Calendario" };

async function Calendar({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await requireProfile();
  const [params, memberships] = await Promise.all([searchParams, getMyTeams(userId)]);
  const week = parseWeek(firstParam(params.semana), new Date());
  const teams = memberships.map(({ team }) => team);
  const range = weekRange(week);
  const [items, blocks] = await Promise.all([
    getCalendarItems(teams, range),
    getAvailability([userId], range),
  ]);
  const availability = blocks.map(
    (block): CalendarItem => ({
      key: `disponibilidad-${block.id}`,
      kind: "disponibilidad",
      title: "Tu disponibilidad",
      detail: block.note,
      startsAt: block.startsAt,
      endsAt: block.endsAt,
      href: null,
      team: "",
      state: block.state,
      blockId: block.id,
    }),
  );

  return (
    <>
      <WeekNav path="/calendario" week={week} />
      {teams.length === 0 ? (
        <p className="text-muted-foreground">
          Aún no estás en un equipo.{" "}
          <Link href="/equipos/crear" className="text-primary underline-offset-4 hover:underline">
            Crea uno
          </Link>{" "}
          o busca en{" "}
          <Link href="/fichajes" className="text-primary underline-offset-4 hover:underline">
            fichajes
          </Link>
          .
        </p>
      ) : (
        <>
          <WeekView
            items={[...items, ...availability]}
            days={weekDays(week)}
            showTeam={teams.length > 1}
          />
          <p className="text-sm text-muted-foreground">
            Calendario de cada equipo:{" "}
            {teams.map(({ slug, nombre }, index) => (
              <span key={slug}>
                {index > 0 && ", "}
                <Link
                  href={`/equipos/${slug}/calendario`}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {nombre}
                </Link>
              </span>
            ))}
            .
          </p>
        </>
      )}
      <MyAvailability blocks={blocks} />
    </>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function CalendarSkeleton() {
  return (
    <>
      <WeekSkeleton />
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <SectionSkeleton lines={5} />
        <SectionSkeleton lines={5} />
      </div>
    </>
  );
}

export default function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-5 pb-16 pt-8 sm:px-8">
        <div className="grid gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Calendario</h1>
          <p className="max-w-[75ch] text-muted-foreground">
            Tus partidos programados, scrims, eventos de equipo y disponibilidad de la
            semana, en tu hora.
          </p>
        </div>
        <Deferred fallback={<CalendarSkeleton />}>
          <Calendar searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
