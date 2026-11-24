import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { getMyInvitations } from "@/lib/teams/queries";

async function TeamsLink({ userId }: { userId: string }) {
  const count = (await getMyInvitations(userId)).length;
  const notice =
    count === 1 ? "1 invitación pendiente" : `${count} invitaciones pendientes`;

  return (
    <Button asChild size="sm" variant="ghost">
      <Link href="/equipos">
        Equipos
        {count > 0 && (
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
            <span aria-hidden>{count}</span>
            <span className="sr-only">, {notice}</span>
          </span>
        )}
      </Link>
    </Button>
  );
}

export async function SessionMenu() {
  const session = await getSession();

  if (!session) {
    return (
      <Button asChild size="sm">
        <Link href="/auth/login">Entrar</Link>
      </Button>
    );
  }

  const { userId, profile } = session;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {profile && !profile.anonimizado_en && <TeamsLink userId={userId} />}
      {/* Una cuenta anonimizada solo puede salir. */}
      {!profile?.anonimizado_en && (
        <Button asChild size="sm" variant="ghost">
          <Link href="/perfil">
            {profile?.nombre_usuario ?? "Completar perfil"}
          </Link>
        </Button>
      )}
      <form action={signOut}>
        <Button type="submit" size="sm" variant="outline">
          Salir
        </Button>
      </form>
    </div>
  );
}
