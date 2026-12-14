"use client";

import { useActionState } from "react";
import { answerInvitation, cancelInvitation } from "@/app/equipos/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";

export function AnswerInvitation({ id, team }: { id: number; team: string }) {
  const [state, formAction, pending] = useActionState(answerInvitation, {});

  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="invitacion_id" value={id} />
      <div className="flex gap-2">
        <Button
          type="submit"
          size="sm"
          name="respuesta"
          value="aceptar"
          disabled={pending}
          aria-label={`Aceptar la invitación de ${team}`}
        >
          Aceptar
        </Button>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          name="respuesta"
          value="rechazar"
          disabled={pending}
          aria-label={`Rechazar la invitación de ${team}`}
        >
          Rechazar
        </Button>
      </div>
      <FormMessage {...state} attempt={state} />
    </form>
  );
}

export function CancelInvitation({
  id,
  username,
}: {
  id: number;
  username: string;
}) {
  const [state, formAction, pending] = useActionState(cancelInvitation, {});

  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="invitacion_id" value={id} />
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={`Cancelar la invitación a ${username}`}
      >
        Cancelar
      </Button>
      <FormMessage {...state} attempt={state} />
    </form>
  );
}
