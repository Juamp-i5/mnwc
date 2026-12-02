import { ConversationList } from "@/components/messages/conversation-list";
import { getConversations } from "@/lib/messages/queries";

/**
 * Dos paneles, como una app de mensajes: las conversaciones a la izquierda y
 * la abierta a la derecha. En celular, la lista va arriba.
 */
export async function MessagesShell({
  userId,
  activeId,
  children,
}: {
  userId: string;
  activeId?: number;
  children: React.ReactNode;
}) {
  const conversations = await getConversations(userId);
  return (
    <div className="grid overflow-hidden rounded-xl border bg-card lg:h-[calc(100vh-12rem)] lg:min-h-[32rem] lg:grid-cols-[20rem_minmax(0,1fr)]">
      <nav
        aria-label="Conversaciones"
        className="max-h-80 overflow-y-auto border-b lg:max-h-none lg:border-b-0 lg:border-r"
      >
        <ConversationList conversations={conversations} activeId={activeId} />
      </nav>
      <div className="flex min-h-[24rem] min-w-0 flex-col">{children}</div>
    </div>
  );
}
