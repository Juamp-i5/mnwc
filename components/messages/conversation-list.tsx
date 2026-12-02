import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { LocalShortDateTime } from "@/components/local-time";
import { TeamBadge } from "@/components/team-badge";
import { type ConversationHeader } from "@/lib/messages/queries";
import { cn } from "@/lib/utils";

export function ConversationImage({
  conversation,
  size,
}: {
  conversation: Pick<ConversationHeader, "image" | "title">;
  size: number;
}) {
  return conversation.image.type === "avatar" ? (
    <Avatar
      url={conversation.image.url}
      username={conversation.title}
      size={size}
      className={size >= 40 ? "size-10 text-sm" : "size-8 text-xs"}
    />
  ) : (
    <TeamBadge name={conversation.title} logoUrl={conversation.image.url} size={size} />
  );
}

/** Las conversaciones, con la abierta marcada y las no leídas en negritas. */
export function ConversationList({
  conversations,
  activeId,
}: {
  conversations: (ConversationHeader & { lastMessage: string | null; isUnread: boolean })[];
  activeId?: number;
}) {
  if (conversations.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Todavía no tienes conversaciones. Escríbele a un jugador desde su perfil, o abre el
        chat de tu equipo o de una scrim.
      </p>
    );
  }
  return (
    <ul className="divide-y">
      {conversations.map((conversation) => (
        <li key={conversation.id}>
          <Link
            href={`/mensajes/${conversation.id}`}
            aria-current={conversation.id === activeId ? "page" : undefined}
            className={cn(
              "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50",
              conversation.id === activeId && "bg-accent",
            )}
          >
            <span style={{ width: 40, height: 40 }} className="grid place-items-center">
              <ConversationImage conversation={conversation} size={40} />
            </span>
            <span className="grid min-w-0">
              <span className={cn("truncate", conversation.isUnread ? "font-bold" : "font-medium")}>
                {conversation.title}
              </span>
              <span className="truncate text-sm text-muted-foreground">
                {conversation.lastMessage ?? conversation.subtitle}
              </span>
            </span>
            <span className="grid justify-items-end gap-1 text-xs text-muted-foreground">
              <LocalShortDateTime iso={conversation.lastAt} />
              {conversation.isUnread && (
                <span className="size-2.5 rounded-full bg-primary">
                  <span className="sr-only">Sin leer</span>
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
