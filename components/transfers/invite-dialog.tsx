"use client";

import { startTransition, useActionState, useEffect, useId, useRef } from "react";
import { invitePlayer } from "@/app/equipos/actions";
import { ContractFields } from "@/components/contract-fields";
import { FormMessage } from "@/components/form-message";
import { MembershipFields } from "@/components/membership-fields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { shakeInvalidField } from "@/lib/motion";
import { type GameRole, type RosterType } from "@/lib/teams/schemas";

/**
 * «Invitar» desde la ficha de un jugador, con el rol ya elegido. Al enviarla
 * se cierra y el aviso queda junto al botón.
 */
export function InviteDialog({
  username,
  roleLabel,
  role,
  type = "titular",
  teams,
}: {
  username: string;
  roleLabel: string;
  /** El rol de juego que se propone; null para staff y manager. */
  role: GameRole | null;
  /** Staff para los roles que no se juegan (staff, manager). */
  type?: RosterType;
  teams: { id: number; name: string }[];
}) {
  const [state, formAction, pending] = useActionState(invitePlayer, {});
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
        aria-label={`Invitar a ${username} como ${roleLabel}`}
        onClick={() => dialogRef.current?.showModal()}
      >
        Invitar
      </Button>
      {state.success && <FormMessage success={state.success} attempt={state} />}
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-titulo`}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border bg-background p-6 text-foreground backdrop:bg-black/60"
      >
        <form
          onSubmit={(event) => {
            // Con action, React vaciaría los campos también cuando hay error.
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            startTransition(() => formAction(formData));
          }}
          className="grid gap-4"
          onInvalidCapture={shakeInvalidField}
        >
          <h2 id={`${id}-titulo`} className="text-lg font-semibold">
            Invitar a {username} como {roleLabel}
          </h2>
          <input type="hidden" name="nombre_usuario" value={username} />
          <div className="grid gap-2">
            <Label htmlFor={`${id}-equipo`}>Equipo</Label>
            <Select id={`${id}-equipo`} name="equipo_id">
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </Select>
          </div>
          <MembershipFields idPrefix={`${id}-miembro`} type={type} role={role} />
          <ContractFields idPrefix={`${id}-contrato`} />
          <div className="grid gap-2">
            <Label htmlFor={`${id}-nota`}>Nota (opcional)</Label>
            <Textarea id={`${id}-nota`} name="nota" rows={2} maxLength={500} />
          </div>
          <p className="text-sm text-muted-foreground">
            Le llega como invitación al equipo; la acepta o la rechaza.
          </p>
          {state.error && <FormMessage error={state.error} attempt={state} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => dialogRef.current?.close()}>
              Volver
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Enviando…" : "Enviar invitación"}
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
