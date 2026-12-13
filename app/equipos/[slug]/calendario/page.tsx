import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createTeamEvent, deleteTeamEvent } from "@/app/calendario/actions";
import { ActionForm } from "@/components/action-form";
import { EditEventDialog } from "@/components/calendar/edit-event-dialog";
import { WeekNav } from "@/components/calendar/week-nav";
import { TeamAvailability } from "@/components/calendar/team-availability";
import { WeekView } from "@/components/calendar/week-view";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InputField, SelectField } from "@/components/form-fields";
import { DateTimeField, LocalDateTime } from "@/components/local-time";
import { SiteHeader } from "@/components/site-header";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requireProfile } from "@/lib/auth/session";
import { EVENT_DURATIONS } from "@/lib/calendar/options";
import { getAvailability, getCalendarItems } from "@/lib/calendar/queries";
import { parseWeek, weekDays, weekRange } from "@/lib/calendar/week";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getTeam } from "@/lib/teams/queries";
import { DetailHeadingSkeleton, HeadingBone, TableSkeleton, WeekSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const team = await getTeam((await params).slug);
  return { title: team ? `Calendario de ${team.name}` : "Equipo no encontrado" };
}

async function TeamCalendar({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { userId } = await requireProfile();
  const { slug } = await params;
  const team = await getTeam(slug);
  const me = team?.members.find((member) => member.userId === userId);
  // Solo lo ven sus miembros; para los demás, no existe.
  if (!team || team.isDissolved || !me) notFound();

  const today = new Date();
  const week = parseWeek(firstParam((await searchParams).semana), today);
  const range = weekRange(week);
  const [items, blocks] = await Promise.all([
    getCalendarItems([{ id: team.id, nombre: team.name, slug }], range),
    getAvailability(
      team.members.map(({ userId }) => userId),
      range,
    ),
  ]);
  const events = items.filter(({ eventId }) => eventId !== undefined);
  const path = `/equipos/${slug}/calendario`;

  return (
    <>
      <div className="grid gap-1">
        <p>
          <Link href={`/equipos/${slug}`} className="underline underline-offset-4">
            {team.name}
          </Link>
        </p>
        <h1 className="text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">
          Calendario del equipo
        </h1>
      </div>
      <WeekNav path={path} week={week} />
      <WeekView items={items} days={weekDays(week)} />

      <section aria-labelledby="disponibilidad" className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="disponibilidad" className="text-xl font-semibold">
            Disponibilidad del equipo
          </h2>
          <Link href="/calendario" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            Marcar la mía
          </Link>
        </div>
        <TeamAvailability
          members={team.members.map(({ userId, username }) => ({ userId, username }))}
          blocks={blocks}
          days={weekDays(week)}
        />
      </section>

      {me.canManage && (
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <section aria-labelledby="nuevo-evento" className="grid gap-3">
            <h2 id="nuevo-evento" className="text-xl font-semibold">
              Agregar evento
            </h2>
            <p className="text-sm text-muted-foreground">
              Entrenamientos, reuniones o revisión de VODs. Lo ven todos los miembros del
              equipo.
            </p>
            <ActionForm action={createTeamEvent} submitLabel="Agregar evento">
              <input type="hidden" name="equipo_id" value={team.id} />
              <InputField name="titulo" label="Título" maxLength={80} />
              <div className="grid gap-4 sm:grid-cols-2">
                <DateTimeField name="inicio_en" label="Inicio" />
                <SelectField
                  name="duracion"
                  label="Duración"
                  options={Object.entries(EVENT_DURATIONS)}
                  defaultValue={60}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="nota">Nota (opcional)</Label>
                <Textarea id="nota" name="nota" maxLength={500} rows={2} />
              </div>
            </ActionForm>
          </section>
          <section aria-labelledby="eventos-semana" className="grid gap-3">
            <h2 id="eventos-semana" className="text-xl font-semibold">
              Eventos de esta semana
            </h2>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay eventos esta semana.</p>
            ) : (
              <ul className="divide-y rounded-xl border bg-card">
                {events.map(({ key, eventId, title, detail, startsAt, endsAt }) => (
                  <li key={key} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <span className="grid">
                      <span className="font-semibold [overflow-wrap:anywhere]">{title}</span>
                      <span className="text-sm text-muted-foreground">
                        <LocalDateTime iso={startsAt} />
                      </span>
                    </span>
                    <span className="flex gap-2">
                      {/* La base no deja cambiar un evento que ya terminó. */}
                      {Date.parse(endsAt!) > today.getTime() && (
                        <EditEventDialog
                          event={{ id: eventId!, title, note: detail, startsAt, endsAt: endsAt! }}
                        />
                      )}
                      <ConfirmDialog
                        action={deleteTeamEvent}
                        fields={{ evento_id: eventId! }}
                        label="Borrar"
                        ariaLabel={`Borrar ${title}`}
                        title="¿Borrar el evento?"
                        description={`Se quita «${title}» del calendario del equipo.`}
                        confirmLabel="Borrar"
                      />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function TeamCalendarSkeleton() {
  return (
    <>
      <DetailHeadingSkeleton />
      <WeekSkeleton />
      <div className="grid gap-3">
        <HeadingBone />
        <TableSkeleton columns={6} rows={5} />
      </div>
    </>
  );
}

export default function TeamCalendarPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-5 pb-16 pt-8 sm:px-8">
        <Deferred fallback={<TeamCalendarSkeleton />}>
          <TeamCalendar params={params} searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
