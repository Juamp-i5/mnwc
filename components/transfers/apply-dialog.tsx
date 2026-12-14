"use client";

import { startTransition, useActionState, useEffect, useId, useRef } from "react";
import { applyToTeam, withdrawApplication } from "@/app/fichajes/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { shakeInvalidField } from "@/lib/motion";
import { type TransferRole } from "@/lib/transfers/options";

/**
 * «Postularme» en un rol del anuncio de un equipo. Al enviarla se cierra y el
 * aviso queda junto al botón.
 */
export function ApplyDialog({
  teamId,
  teamName,
  role,
  roleLabel,
}: {
  teamId: number;
  teamName: string;
  role: TransferRole;
  roleLabel: string;
}) {
  const [state, formAction, pending] = useActionState(applyToTeam, {});
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    if (state.success) dialogRef.current?.close();
  }, [state]);

  return (
    <div className="grid justify-items-start gap-1.5">
      <Button
        type="button"
        size="sm"
        aria-label={`Postularme a ${teamName} como ${roleLabel}`}
        onClick={() => dialogRef.current?.showModal()}
      >
        Postularme
      </Button>
      {state.success && <FormMessage success={state.success} attempt={state} />}
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-titulo`}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border bg-background p-6 text-foreground backdrop:bg-black/60"
      >
        <form
          onSubmit={(event) => {
            // Con action, React vaciaría la nota también cuando hay error.
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            startTransition(() => formAction(formData));
          }}
          className="grid gap-4"
          onInvalidCapture={shakeInvalidField}
        >
          <h2 id={`${id}-titulo`} className="text-lg font-semibold">
            Postularme a {teamName} como {roleLabel}
          </h2>
          <input type="hidden" name="equipo_id" value={teamId} />
          <input type="hidden" name="rol" value={role} />
          <div className="grid gap-2">
            <Label htmlFor={`${id}-nota`}>Nota para el equipo (opcional)</Label>
            <Textarea
              id={`${id}-nota`}
              name="nota"
              rows={3}
              maxLength={500}
              placeholder="Tu experiencia, horarios o por qué te interesa."
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Le llega al propietario y a los managers. Si te aceptan, entras directo al equipo.
          </p>
          {state.error && <FormMessage error={state.error} attempt={state} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => dialogRef.current?.close()}>
              Volver
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Enviando…" : "Enviar postulación"}
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

/** Retira una postulación pendiente. */
export function WithdrawApplicationButton({
  applicationId,
  label,
}: {
  applicationId: number;
  /** Para lectores de pantalla: a qué equipo y rol. */
  label: string;
}) {
  const [state, formAction, pending] = useActionState(withdrawApplication, {});
  return (
    <form action={formAction} className="grid justify-items-start gap-1.5">
      <input type="hidden" name="postulacion_id" value={applicationId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending} aria-label={label}>
        {pending ? "Retirando…" : "Retirar postulación"}
      </Button>
      {state.error && <FormMessage error={state.error} attempt={state} />}
    </form>
  );
}
