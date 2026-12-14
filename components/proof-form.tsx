"use client";

import { startTransition, useActionState, useRef, useTransition } from "react";
import { markPrizePaid } from "@/app/torneos/prize-actions";
import { FormMessage, useFormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import {
  PROOF_BUCKET,
  PROOF_TYPES,
  proofPath,
  validateProof,
} from "@/lib/tournaments/prize";
import { shakeInvalidField } from "@/lib/motion";

/** Sube el comprobante a la carpeta del pago y lo marca pagado. */
export function ProofForm({ paymentId }: { paymentId: number }) {
  const [state, formAction, pending] = useActionState(markPrizePaid, {});
  const [shown, showLocal] = useFormMessage(state);
  const [uploading, startUpload] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const id = `comprobante-${paymentId}`;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    const invalid = file ? validateProof(file) : "Sube el comprobante del pago.";
    showLocal(invalid);
    if (!file || invalid) return;

    startUpload(async () => {
      const path = proofPath(paymentId, file.type, crypto.randomUUID());
      const { error } = await createClient()
        .storage.from(PROOF_BUCKET)
        .upload(path, file, { contentType: file.type });
      if (error) {
        showLocal("No se pudo subir el comprobante. Inténtalo de nuevo.");
        return;
      }
      const formData = new FormData();
      formData.set("pago_id", String(paymentId));
      formData.set("comprobante_ruta", path);
      startTransition(() => formAction(formData));
    });
  }

  const busy = pending || uploading;
  return (
    <form onSubmit={submit} className="grid gap-3" onInvalidCapture={shakeInvalidField}>
      <div className="grid gap-2">
        <Label htmlFor={id}>Comprobante del pago</Label>
        <input
          ref={fileRef}
          id={id}
          type="file"
          accept={PROOF_TYPES.join(",")}
          aria-describedby={`${id}-ayuda`}
          className="w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-foreground"
        />
        <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">
          PDF, PNG, JPEG o WebP de hasta 5 MB. Lo ven los admins y el propietario
          que cobra.
        </p>
      </div>
      <FormMessage {...shown} attempt={shown} />
      <div>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? "Enviando…" : "Marcar pagado"}
        </Button>
      </div>
    </form>
  );
}
