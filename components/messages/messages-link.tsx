import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { countUnreadConversations } from "@/lib/messages/queries";

/** Acceso a Mensajes en el encabezado, con las conversaciones sin leer. */
export async function MessagesLink() {
  const count = await countUnreadConversations();
  const label = count > 0 ? `Mensajes, ${count} sin leer` : "Mensajes";
  return (
    <Link
      href="/mensajes"
      aria-label={label}
      className="relative grid size-10 place-items-center rounded-md border text-foreground transition-colors hover:bg-accent"
    >
      <MessageSquare aria-hidden className="size-[18px]" />
      {count > 0 && (
        <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold leading-5 text-primary-foreground">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
