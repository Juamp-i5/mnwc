import type { Metadata } from "next";
import Link from "next/link";
import { LocalDate } from "@/components/local-time";
import { PageHeading } from "@/components/page-heading";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { isAdmin, requireProfile } from "@/lib/auth/session";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { TICKET_STATES, TICKET_TYPES, type TicketState } from "@/lib/support/options";
import { getTickets } from "@/lib/support/queries";
import { cn } from "@/lib/utils";
import { RowListSkeleton } from "@/components/page-skeletons";
import { Deferred, Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Soporte" };

const STATE_STYLES: Record<TicketState, string> = {
  abierto: "bg-maybe/15 text-maybe",
  respondido: "bg-primary/15 text-primary",
  cerrado: "bg-secondary text-muted-foreground",
};

function readState(value: string | undefined): TicketState | undefined {
  return value && Object.hasOwn(TICKET_STATES, value) ? (value as TicketState) : undefined;
}

async function Tickets({ searchParams }: { searchParams: SearchParams }) {
  await requireProfile();
  const state = readState(firstParam((await searchParams).estado));
  const [tickets, admin] = await Promise.all([getTickets(state), isAdmin()]);

  const tab = (value: TicketState | undefined, label: string) => (
    <Link
      href={value ? `/soporte?estado=${value}` : "/soporte"}
      aria-current={state === value ? "page" : undefined}
      className={cn(
        "rounded-md px-3 py-2 text-sm font-semibold",
        state === value ? "bg-primary text-primary-foreground" : "hover:bg-muted",
      )}
    >
      {label}
    </Link>
  );

  return (
    <>
      <nav aria-label="Estado de los tickets" className="flex flex-wrap gap-2">
        {tab(undefined, "Todos")}
        {tab("abierto", admin ? "Por responder" : "Esperando a un admin")}
        {tab("respondido", "Respondidos")}
        {tab("cerrado", "Cerrados")}
      </nav>
      <section aria-labelledby="tickets" className="grid gap-3">
        <h2 id="tickets" className="sr-only">
          {admin ? "Tickets de todos" : "Tus tickets"}
        </h2>
        {tickets.length === 0 ? (
          <p className="text-muted-foreground">
            {state ? "No hay tickets con este estado." : "Todavía no hay tickets."}
          </p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  href={`/soporte/${ticket.id}`}
                  className="grid gap-1 p-4 transition-colors hover:bg-accent/50 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4"
                >
                  <span className="grid min-w-0 gap-0.5">
                    <span className="font-semibold [overflow-wrap:anywhere]">{ticket.subject}</span>
                    <span className="text-sm text-muted-foreground">
                      {TICKET_TYPES[ticket.type]}
                      {admin && ` · de ${ticket.author}`} · <LocalDate iso={ticket.updatedAt} />
                    </span>
                  </span>
                  <span
                    className={cn(
                      "justify-self-start rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      STATE_STYLES[ticket.state],
                    )}
                  >
                    {admin && ticket.state === "abierto" ? "Por responder" : TICKET_STATES[ticket.state]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function TicketsSkeleton() {
  return (
    <>
      <div aria-hidden className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-20 rounded-full" />
        <Skeleton className="h-9 w-24 rounded-full" />
        <Skeleton className="h-9 w-20 rounded-full" />
        <Skeleton className="h-9 w-24 rounded-full" />
      </div>
      <RowListSkeleton rows={5} media />
    </>
  );
}

export default function SupportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-5xl gap-6 px-5 pb-16 pt-8 sm:px-8">
        <PageHeading
          title="Soporte"
          description="Reseñas, sugerencias y reportes. Cada ticket es una conversación privada entre tú y los admins."
          actions={
            <Button asChild>
              <Link href="/soporte/nuevo">Abrir ticket</Link>
            </Button>
          }
        />
        <Deferred fallback={<TicketsSkeleton />}>
          <Tickets searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
