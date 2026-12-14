import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  blockPlayer,
  reportConversation,
  sendMessage,
  unblockPlayer,
} from "@/app/mensajes/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LocalShortDateTime } from "@/components/local-time";
import { AutoRefresh } from "@/components/messages/auto-refresh";
import { ConversationImage } from "@/components/messages/conversation-list";
import { MarkRead } from "@/components/messages/mark-read";
import { MessagesShell } from "@/components/messages/messages-shell";
import { SiteHeader } from "@/components/site-header";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requireProfile } from "@/lib/auth/session";
import { getConversation } from "@/lib/messages/queries";
import { idSchema } from "@/lib/teams/schemas";
import { cn } from "@/lib/utils";
import { ChatSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

type Params = Promise<{ id: string }>;

export const metadata: Metadata = { title: "Mensajes" };

async function Conversation({ params }: { params: Params }) {
  const { userId } = await requireProfile();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const conversation = await getConversation(id.data, userId);
  // Para quien no participa, la RLS no la muestra.
  if (!conversation) notFound();
  const lastId = conversation.messages.at(-1)?.id ?? null;

  return (
    <MessagesShell userId={userId} activeId={conversation.id}>
      <AutoRefresh />
      <MarkRead conversationId={conversation.id} lastMessageId={lastId} />
      <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
        <ConversationImage conversation={conversation} size={40} />
        <div className="grid min-w-0 flex-1">
          <h2 className="truncate font-semibold">
            {conversation.href ? (
              <Link href={conversation.href} className="hover:underline">
                {conversation.title}
              </Link>
            ) : (
              conversation.title
            )}
          </h2>
          <p className="text-xs text-muted-foreground">
            {conversation.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {conversation.otherUsername && (
            <ConfirmDialog
              action={conversation.blockedByMe ? unblockPlayer : blockPlayer}
              fields={{ nombre_usuario: conversation.otherUsername }}
              label={conversation.blockedByMe ? "Desbloquear" : "Bloquear"}
              ariaLabel={`${conversation.blockedByMe ? "Desbloquear" : "Bloquear"} a ${conversation.otherUsername}`}
              title={
                conversation.blockedByMe
                  ? `¿Desbloquear a ${conversation.otherUsername}?`
                  : `¿Bloquear a ${conversation.otherUsername}?`
              }
              description={
                conversation.blockedByMe
                  ? "Podrán volver a escribirse."
                  : "Ninguno de los dos podrá escribirle al otro. Para reportarlo, usa «Reportar»."
              }
              confirmLabel={
                conversation.blockedByMe ? "Desbloquear" : "Bloquear"
              }
            />
          )}
          {conversation.messages.length > 0 && (
            <ConfirmDialog
              action={reportConversation}
              fields={{ conversacion_id: conversation.id }}
              label="Reportar"
              ariaLabel="Reportar conversación"
              title="¿Reportar la conversación?"
              description="Se abre un ticket en Soporte con la conversación hasta ahora. Solo así un admin la lee."
              confirmLabel="Reportar"
            >
              <div className="grid gap-2">
                <Label htmlFor="motivo_reporte">Qué pasó</Label>
                <Textarea
                  id="motivo_reporte"
                  name="motivo"
                  required
                  maxLength={2000}
                  rows={4}
                />
              </div>
            </ConfirmDialog>
          )}
        </div>
      </div>

      {/* Al revés: el último mensaje queda abajo sin mover la vista. */}
      <section
        aria-label="Mensajes de la conversación"
        className="flex flex-1 flex-col-reverse overflow-y-auto px-5 py-4"
      >
        {conversation.messages.length === 0 ? (
          <p className="m-auto text-sm text-muted-foreground">
            Todavía no hay mensajes.
          </p>
        ) : (
          <ol className="grid gap-3">
            {conversation.messages.map((message) => (
              <li
                key={message.id}
                className={cn(
                  "flex max-w-[80%] items-end gap-2",
                  message.isMine
                    ? "justify-self-end flex-row-reverse"
                    : "justify-self-start",
                )}
              >
                {!message.isMine && (
                  <Avatar
                    url={message.avatarUrl}
                    username={message.author}
                    size={28}
                    className="size-7 text-xs"
                  />
                )}
                <div
                  className={cn(
                    "grid gap-1 rounded-2xl px-3.5 py-2",
                    message.isMine
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary",
                  )}
                >
                  {!message.isMine && conversation.kind !== "directa" && (
                    <span className="text-xs font-semibold">
                      {message.author}
                    </span>
                  )}
                  <p className="whitespace-pre-line break-words">
                    {message.text}
                  </p>
                  <span
                    className={cn(
                      "text-[11px]",
                      message.isMine
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground",
                    )}
                  >
                    <LocalShortDateTime iso={message.createdAt} />
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="border-t p-4">
        {conversation.blockedByMe ? (
          <p className="text-sm text-muted-foreground">
            Bloqueaste a {conversation.otherUsername}. Desbloquéalo para
            escribirle.
          </p>
        ) : (
          <ActionForm action={sendMessage} submitLabel="Enviar">
            <input
              type="hidden"
              name="conversacion_id"
              value={conversation.id}
            />
            <Label htmlFor="texto" className="sr-only">
              Mensaje
            </Label>
            <Textarea
              id="texto"
              name="texto"
              rows={2}
              maxLength={2000}
              required
              placeholder="Escribe un mensaje"
            />
          </ActionForm>
        )}
      </div>
    </MessagesShell>
  );
}

export default function ConversationPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-5 pb-16 pt-8 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Mensajes</h1>
        <Deferred fallback={<ChatSkeleton />}>
          <Conversation params={params} />
        </Deferred>
      </main>
    </>
  );
}
