import type { Metadata } from "next";
import { openNotification } from "@/app/notificaciones/actions";
import { MarkAllRead } from "@/components/mark-all-read";
import { NotificationText } from "@/components/notification-text";
import { SiteHeader } from "@/components/site-header";
import { requireProfile } from "@/lib/auth/session";
import {
  describeNotification,
  formatElapsed,
} from "@/lib/notifications/describe";
import { countUnread, getNotifications } from "@/lib/notifications/queries";
import { cn } from "@/lib/utils";
import { CardGridSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Notificaciones" };

type Notification = Awaited<ReturnType<typeof getNotifications>>[number];

function NotificationItem({
  notification: { id, content, createdAt, isUnread },
  now,
}: {
  notification: Notification;
  now: Date;
}) {
  const { status } = describeNotification(content);
  const details = [status, formatElapsed(new Date(createdAt), now)];

  return (
    <li>
      <form action={openNotification}>
        <input type="hidden" name="notificacion_id" value={id} />
        <input type="hidden" name="tipo" value={content.type} />
        {"ref" in content && content.ref && (
          <input type="hidden" name="ref" value={content.ref} />
        )}
        <button
          type="submit"
          className={cn(
            "grid w-full gap-1 rounded-xl border p-4 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isUnread && "border-primary",
          )}
        >
          <span className={cn("break-words", isUnread && "font-medium")}>
            {isUnread && <span className="text-primary">Sin leer: </span>}
            <NotificationText content={content} />
          </span>
          <span className="text-sm text-muted-foreground">
            {details.filter(Boolean).join(" · ")}
          </span>
        </button>
      </form>
    </li>
  );
}

async function Notifications() {
  const { userId } = await requireProfile();
  const [notifications, unread] = await Promise.all([
    getNotifications(userId),
    countUnread(userId),
  ]);
  if (notifications.length === 0) {
    return <p className="text-muted-foreground">No tienes notificaciones.</p>;
  }

  const now = new Date();
  return (
    <>
      {unread > 0 && <MarkAllRead lastId={notifications[0].id} />}
      <ul className="grid gap-3">
        {notifications.map((notification) => (
          <NotificationItem
            key={notification.id}
            notification={notification}
            now={now}
          />
        ))}
      </ul>
    </>
  );
}

export default function NotificationsPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-3xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Notificaciones</h1>
        <Deferred fallback={<CardGridSkeleton className="gap-3" count={5} lines={1} />}>
          <Notifications />
        </Deferred>
      </main>
    </>
  );
}
