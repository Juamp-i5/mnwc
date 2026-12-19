"use client";

import { RoleLabel } from "@/components/role-icon";
import { startTransition, useActionState, useId } from "react";
import Link from "next/link";
import { answerApplication } from "@/app/fichajes/actions";
import { Avatar } from "@/components/avatar";
import { ExpandableText } from "@/components/expandable-text";
import { FormMessage } from "@/components/form-message";
import { LocalShortDateTime } from "@/components/local-time";
import { MembershipFields } from "@/components/membership-fields";
import { Button } from "@/components/ui/button";
import { suggestedPlace, TRANSFER_ROLES, type TransferRole } from "@/lib/transfers/options";

/**
 * Una postulación pendiente en Editar equipo: aceptar con el lugar en el
 * equipo (propone el rol al que se postuló) o rechazar.
 */
export function ApplicationReview({
  id,
  username,
  avatarUrl,
  role,
  note,
  createdAt,
}: {
  id: number;
  username: string;
  avatarUrl: string | null;
  role: TransferRole;
  note: string | null;
  createdAt: string;
}) {
  const [state, formAction, pending] = useActionState(answerApplication, {});
  const fieldId = useId();

  return (
    <form
      onSubmit={(event) => {
        // El botón que la envió dice si acepta o rechaza; con action, React
        // reiniciaría el lugar elegido también cuando hay error.
        event.preventDefault();
        const formData = new FormData(event.currentTarget, event.nativeEvent.submitter);
        startTransition(() => formAction(formData));
      }}
      className="grid gap-3 p-4"
    >
      <input type="hidden" name="postulacion_id" value={id} />
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Avatar url={avatarUrl} username={username} size={32} className="size-8" />
        <Link
          href={`/jugadores/${username}`}
          className="break-all font-semibold underline-offset-4 hover:underline"
        >
          {username}
        </Link>
        <span className="text-sm text-muted-foreground">
          como <RoleLabel role={role}>{TRANSFER_ROLES[role]}</RoleLabel> ·{" "}
          <LocalShortDateTime iso={createdAt} />
        </span>
      </p>
      {note && (
        <ExpandableText className="text-sm text-muted-foreground">{note}</ExpandableText>
      )}
      <MembershipFields
        idPrefix={`${fieldId}-lugar`}
        type={suggestedPlace(role).type}
        role={suggestedPlace(role).role}
      />
      {state.error && <FormMessage error={state.error} attempt={state} />}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          name="aceptar"
          value="si"
          disabled={pending}
          aria-label={`Aceptar a ${username}`}
        >
          Aceptar
        </Button>
        <Button
          type="submit"
          name="aceptar"
          value="no"
          variant="outline"
          disabled={pending}
          aria-label={`Rechazar a ${username}`}
          formNoValidate
        >
          Rechazar
        </Button>
      </div>
    </form>
  );
}
