"use client";

import { useEffect } from "react";
import { markConversationRead } from "@/app/mensajes/actions";

/** Al ver la conversación, y cada vez que llega un mensaje, la marca leída. */
export function MarkRead({
  conversationId,
  lastMessageId,
}: {
  conversationId: number;
  lastMessageId: number | null;
}) {
  useEffect(() => {
    if (lastMessageId !== null) void markConversationRead(conversationId);
  }, [conversationId, lastMessageId]);

  return null;
}
