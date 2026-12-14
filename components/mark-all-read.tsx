"use client";

import { useActionState } from "react";
import { markAllRead } from "@/app/notificaciones/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";

/** Hasta la última que se ve: una que llegue después sigue sin leer. */
export function MarkAllRead({ lastId }: { lastId: number }) {
  const [state, formAction, pending] = useActionState(markAllRead, {});

  return (
    <form action={formAction} className="grid justify-items-start gap-2">
      <input type="hidden" name="hasta_id" value={lastId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Marcar todas como leídas
      </Button>
      <FormMessage {...state} attempt={state} />
    </form>
  );
}
