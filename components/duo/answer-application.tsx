"use client";

import { useActionState } from "react";
import { answerApplication } from "@/app/duo/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";

export function AnswerApplication({
  id,
  username,
}: {
  id: number;
  username: string;
}) {
  const [state, formAction, pending] = useActionState(answerApplication, {});

  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="postulacion_id" value={id} />
      <div className="flex gap-2">
        <Button
          type="submit"
          size="sm"
          name="respuesta"
          value="aceptar"
          disabled={pending}
          aria-label={`Aceptar a ${username}`}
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
          aria-label={`Rechazar a ${username}`}
        >
          Rechazar
        </Button>
      </div>
      <FormMessage {...state} attempt={state} />
    </form>
  );
}
