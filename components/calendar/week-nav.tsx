import Link from "next/link";
import { Button } from "@/components/ui/button";
import { shiftWeek } from "@/lib/calendar/week";

/** Semana anterior, esta semana y siguiente, con la fecha en la dirección. */
export function WeekNav({ path, week }: { path: string; week: string }) {
  const link = (start: string) => `${path}?semana=${start}`;
  return (
    <nav aria-label="Semanas" className="flex flex-wrap items-center gap-2">
      <Button asChild variant="outline" size="sm">
        <Link href={link(shiftWeek(week, -1))}>Semana anterior</Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link href={path}>Esta semana</Link>
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link href={link(shiftWeek(week, 1))}>Semana siguiente</Link>
      </Button>
    </nav>
  );
}
