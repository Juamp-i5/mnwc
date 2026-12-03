import { Bell } from "lucide-react";
import Link from "next/link";
import { countUnread } from "@/lib/notifications/queries";

export async function NotificationBell({ userId }: { userId: string }) {
  const count = await countUnread(userId);
  const label =
    count > 0 ? `Notificaciones, ${count} sin leer` : "Notificaciones";

  return (
    <Link
      href="/notificaciones"
      aria-label={label}
      className="relative grid size-10 place-items-center rounded-md border text-foreground transition-colors hover:bg-accent"
    >
      <Bell aria-hidden className="size-[18px]" />
      {count > 0 && (
        <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold leading-5 text-primary-foreground">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
