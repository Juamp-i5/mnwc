import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/auth/actions";
import { NotificationBell } from "@/components/notification-bell";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { RiotAutoCheck } from "@/components/riot-forms";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { getVerification, isRiotEnabled } from "@/lib/riot/server";

/** Comprueba la cuenta pendiente desde cualquier página. */
async function RiotCheck({ userId }: { userId: string }) {
  if (!isRiotEnabled()) return null;

  const verification = await getVerification(userId);
  if (!verification || verification.failed) return null;

  const { nextAt, waitSeconds } = verification;
  return <RiotAutoCheck key={nextAt} waitSeconds={waitSeconds} hidden />;
}

export async function SessionMenu({ checkRiot }: { checkRiot: boolean }) {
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
      {profile && !profile.anonimizado_en && (
        <>
          <RefreshOnReturn />
          {checkRiot && (
            <Suspense>
              <RiotCheck userId={userId} />
            </Suspense>
          )}
          <NotificationBell userId={userId} />
          <Button asChild size="sm" variant="ghost">
            <Link href="/equipos">Equipos</Link>
          </Button>
        </>
      )}
      {/* Una cuenta anonimizada solo puede salir. */}
      {/* Tu perfil se abre como lo ven los demás; desde ahí se edita. */}
      {!profile?.anonimizado_en && (
        <Button asChild size="sm" variant="ghost">
          <Link
            href={
              profile ? `/jugadores/${profile.nombre_usuario}` : "/perfil/crear"
            }
          >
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
