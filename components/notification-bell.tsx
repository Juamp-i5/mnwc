import { Bell } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { countUnread } from "@/lib/notifications/queries";

export async function NotificationBell({ userId }: { userId: string }) {
  const count = await countUnread(userId);
  const label =
    count > 0 ? `Notificaciones, ${count} sin leer` : "Notificaciones";

  return (
    <Button asChild size="sm" variant="ghost">
      <Link href="/notificaciones" aria-label={label}>
        <Bell aria-hidden />
        {count > 0 && (
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
            {count}
          </span>
        )}
      </Link>
    </Button>
  );
}
