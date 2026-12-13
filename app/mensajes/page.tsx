import type { Metadata } from "next";
import { MessagesShell } from "@/components/messages/messages-shell";
import { SiteHeader } from "@/components/site-header";
import { requireProfile } from "@/lib/auth/session";
import { ChatSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Mensajes" };

async function Inbox() {
  const { userId } = await requireProfile();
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
