import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { closeTicket, replyTicket } from "@/app/soporte/actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LocalDateTime } from "@/components/local-time";
import { SiteHeader } from "@/components/site-header";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isAdmin, requireProfile } from "@/lib/auth/session";
import { getProfileEmail, getProfilePhone } from "@/lib/profile/queries";
import { TICKET_STATES, TICKET_TYPES } from "@/lib/support/options";
import {
  getReportedConversation,
  getTicket,
  REPORTED_MESSAGES_LIMIT,
} from "@/lib/support/queries";
import { idSchema } from "@/lib/teams/schemas";
import { cn } from "@/lib/utils";
import { ButtonBone, TextLines, TitleBone } from "@/components/page-skeletons";
import { Deferred, Skeleton, SkeletonCard } from "@/components/ui/skeleton";

type Params = Promise<{ id: string }>;

export const metadata: Metadata = { title: "Ticket de soporte" };

async function Ticket({ params }: { params: Params }) {
  const { userId } = await requireProfile();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const [ticket, admin] = await Promise.all([getTicket(id.data), isAdmin()]);
  // Para quien no es su dueño ni admin, la RLS no lo muestra.
  if (!ticket) notFound();
  const isOwner = ticket.ownerId === userId;
  // Para responder por fuera si hace falta; solo un admin lo ve.
  // Solo un admin lee la conversación que se reportó.
  const reported =
    admin && ticket.reportsConversation ? await getReportedConversation(ticket.id) : null;
  const [authorEmail, authorPhone] =
    admin && !isOwner
      ? await Promise.all([getProfileEmail(ticket.ownerId), getProfilePhone(ticket.ownerId)])
      : [null, null];
  const isClosed = ticket.state === "cerrado";

  return (
    <>
      <div className="grid gap-1.5 border-b pb-6">
        <Link
          href="/soporte"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← Soporte
        </Link>
        <h1 className="text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">
          {ticket.subject}
        </h1>
        <p className="text-muted-foreground">
          {TICKET_TYPES[ticket.type]} · {TICKET_STATES[ticket.state]}
          {!isOwner && ` · de ${ticket.author}`}
        </p>
        {authorEmail && (
          <p className="text-sm">
            Correo de {ticket.author}: <span className="break-all font-medium">{authorEmail}</span>
          </p>
        )}
        {authorPhone && (
          <p className="text-sm">
            Celular de {ticket.author}: <span className="font-medium">{authorPhone}</span>
          </p>
        )}
        {(ticket.reportedPlayer || ticket.reportedTeam) && (
          <p className="text-sm">
            Reporta a{" "}
            {ticket.reportedPlayer && (
              <Link
                href={`/jugadores/${ticket.reportedPlayer}`}
                className="font-semibold underline underline-offset-4"
              >
                {ticket.reportedPlayer}
              </Link>
            )}
            {ticket.reportedPlayer && ticket.reportedTeam && " y a "}
            {ticket.reportedTeam && (
              <Link
                href={`/equipos/${ticket.reportedTeam.slug}`}
                className="font-semibold underline underline-offset-4"
              >
                {ticket.reportedTeam.nombre}
              </Link>
            )}
          </p>
        )}
      </div>

      {reported && (
        <section aria-labelledby="conversacion_reportada" className="grid gap-3">
          <h2 id="conversacion_reportada" className="text-xl font-semibold">
            Conversación reportada
          </h2>
          <p className="text-sm text-muted-foreground">
            {reported.length >= REPORTED_MESSAGES_LIMIT
              ? `Los últimos ${REPORTED_MESSAGES_LIMIT} mensajes hasta el momento del reporte.`
              : "Los mensajes hasta el momento del reporte."}{" "}
            Solo los admins la ven aquí.
          </p>
          <ol className="grid gap-2 rounded-xl border p-4">
            {reported.map((message) => (
              <li key={message.key} className="grid gap-0.5">
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{message.author}</span> ·{" "}
                  <LocalDateTime iso={message.createdAt} />
                </p>
                <p className="whitespace-pre-line break-words">{message.text}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="conversacion" className="grid gap-4">
        <h2 id="conversacion" className="sr-only">
          Conversación
        </h2>
        <ol className="grid gap-3">
          {ticket.messages.map((message) => (
            <li
              key={message.id}
              className={cn(
                "grid max-w-[46rem] gap-1.5 rounded-xl border p-4",
                message.fromAdmin
                  ? "justify-self-end border-primary/40 bg-primary/10"
                  : "justify-self-start bg-card",
              )}
            >
              <p className="text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {message.fromAdmin ? `${message.author} · Admin` : message.author}
                </span>{" "}
                · <LocalDateTime iso={message.createdAt} />
              </p>
              <p className="whitespace-pre-line break-words">{message.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {isClosed ? (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          Este ticket está cerrado. Si necesitas algo más,{" "}
          <Link href="/soporte/nuevo" className="text-primary underline-offset-4 hover:underline">
            abre otro
          </Link>
          .
        </p>
      ) : (
        <section aria-labelledby="responder" className="grid gap-3 rounded-xl border bg-card p-5 sm:p-6">
          <h2 id="responder" className="text-base font-semibold">
            Responder
          </h2>
          <ActionForm action={replyTicket} submitLabel="Enviar mensaje">
            <input type="hidden" name="ticket_id" value={ticket.id} />
            <div className="grid gap-2">
              <Label htmlFor="texto">Mensaje</Label>
              <Textarea id="texto" name="texto" rows={4} maxLength={2000} required />
            </div>
          </ActionForm>
          {admin && (
            <div className="border-t pt-4">
              <ConfirmDialog
                action={closeTicket}
                fields={{ ticket_id: ticket.id }}
                label="Cerrar ticket"
                title="¿Cerrar el ticket?"
                description="Ya no recibirá mensajes. Se le avisa a quien lo abrió."
                confirmLabel="Cerrar ticket"
              />
            </div>
          )}
        </section>
      )}
    </>
  );
}

/** Lo que se ve mientras carga, con la forma de la página. */
function TicketSkeleton() {
  return (
    <>
      <div aria-hidden className="grid gap-1.5 border-b pb-6">
        <Skeleton className="h-3 w-24" />
        <TitleBone />
        <TextLines count={2} />
      </div>
      <SkeletonCard className="grid max-w-[46rem] gap-1.5 p-4">
        <TextLines count={3} />
      </SkeletonCard>
      <SkeletonCard className="ml-auto grid w-full max-w-[46rem] gap-1.5 p-4">
        <TextLines count={2} offset={2} />
      </SkeletonCard>
      <SkeletonCard className="grid gap-4 p-5">
        <Skeleton className="h-24 w-full" />
        <ButtonBone className="justify-self-end" />
      </SkeletonCard>
    </>
  );
}

export default function TicketPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-5xl gap-6 px-5 pb-16 pt-8 sm:px-8">
        <Deferred fallback={<TicketSkeleton />}>
          <Ticket params={params} />
        </Deferred>
      </main>
    </>
  );
}
