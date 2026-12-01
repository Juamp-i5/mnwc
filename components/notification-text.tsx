"use client";

import { useTimeZone } from "@/components/local-time";
import {
  describeNotification,
  type NotificationContent,
} from "@/lib/notifications/describe";

/** El texto del aviso, con sus fechas en la zona de quien lo lee. */
export function NotificationText({ content }: { content: NotificationContent }) {
  const timeZone = useTimeZone();
  return <>{describeNotification(content, timeZone ?? undefined).text}</>;
}
