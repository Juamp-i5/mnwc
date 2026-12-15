import type { Metadata } from "next";
import Link from "next/link";
import { MessagesShell } from "@/components/messages/messages-shell";
import { SiteHeader } from "@/components/site-header";
import { requireProfile } from "@/lib/auth/session";
import { ChatSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { getConversations } from "@/lib/messages/queries";

export const metadata: Metadata = { title: "Mensajes" };

/** Sin conversaciones: cómo empezar una, en vez de dos paneles vacíos. */
function EmptyInbox() {
  return (
    <section
      aria-labelledby="sin-conversaciones"
      className="grid max-w-2xl gap-4 rounded-xl border bg-card p-6"
    >
      <h2 id="sin-conversaciones" className="text-lg font-semibold">
        Todavía no tienes conversaciones
      </h2>
      <ul className="grid list-disc gap-1.5 pl-5 text-muted-foreground">
        <li>Para escribirle a un jugador, entra a su perfil y pulsa «Enviar mensaje».</li>
        <li>Tu equipo tiene su chat: ábrelo con «Chat del equipo» en la página del equipo.</li>
        <li>Cada scrim tomada tiene un chat con el otro equipo, en la página de la scrim.</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/equipos">Mis equipos</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/fichajes?ver=jugadores">Buscar jugadores</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/scrims">Scrims</Link>
        </Button>
      </div>
    </section>
  );
}

async function Inbox() {
  const { userId } = await requireProfile();
  const conversations = await getConversations(userId);
  if (conversations.length === 0) return <EmptyInbox />;
  return (
    <MessagesShell userId={userId}>
      <div className="grid flex-1 place-items-center p-8 text-center text-sm text-muted-foreground">
        <p className="max-w-[40ch]">
          Elige una conversación. Para escribirle a alguien nuevo, entra a su perfil y pulsa
          «Enviar mensaje».
        </p>
      </div>
    </MessagesShell>
  );
}

export default function MessagesPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-5 pb-16 pt-8 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Mensajes</h1>
        <Deferred fallback={<ChatSkeleton conversation={false} />}>
          <Inbox />
        </Deferred>
      </main>
    </>
  );
}
