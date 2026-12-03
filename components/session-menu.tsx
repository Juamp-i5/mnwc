import Link from "next/link";
import { Suspense } from "react";
import { AccountMenu } from "@/components/account-menu";
import { MessagesLink } from "@/components/messages/messages-link";
import { NotificationBell } from "@/components/notification-bell";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { RiotAutoCheck } from "@/components/riot-forms";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { getVerification, isRiotEnabled } from "@/lib/riot/server";
import { avatarUrl } from "@/lib/storage-url";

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
      <Button asChild>
        <Link href="/auth/login">Entrar</Link>
      </Button>
    );
  }

  const { userId, profile } = session;
  const anonymized = Boolean(profile?.anonimizado_en);

  return (
    <div className="flex items-center gap-2">
      {profile && !anonymized && (
        <>
          <RefreshOnReturn />
          {checkRiot && (
            <Suspense>
              <RiotCheck userId={userId} />
            </Suspense>
          )}
          <MessagesLink />
          <NotificationBell userId={userId} />
        </>
      )}
      <AccountMenu
        username={anonymized ? null : (profile?.nombre_usuario ?? null)}
        avatarUrl={anonymized ? null : avatarUrl(profile?.avatar_ruta)}
        anonymized={anonymized}
      />
    </div>
  );
}
