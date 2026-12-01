import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { WeekNav } from "@/components/calendar/week-nav";
import { WeekView } from "@/components/calendar/week-view";
import { SiteHeader } from "@/components/site-header";
import { requireProfile } from "@/lib/auth/session";
import { getCalendarItems } from "@/lib/calendar/queries";
import { parseWeek, weekDays, weekRange } from "@/lib/calendar/week";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getMyTeams } from "@/lib/teams/queries";

export const metadata: Metadata = { title: "Calendario" };

async function Calendar({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await requireProfile();
  const [params, memberships] = await Promise.all([searchParams, getMyTeams(userId)]);
  const week = parseWeek(firstParam(params.semana), new Date());
  const teams = memberships.map(({ team }) => team);
  const items = await getCalendarItems(teams, weekRange(week));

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
          <WeekView items={items} days={weekDays(week)} showTeam={teams.length > 1} />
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
            Tus partidos programados, scrims y eventos de equipo de la semana, en tu
            hora.
          </p>
        </div>
        <Suspense fallback={<p>Cargando…</p>}>
          <Calendar searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
