"use client";

import { startTransition, useActionState, useRef, useTransition } from "react";
import { reportResult } from "@/app/torneos/match-actions";
import { FormMessage, useFormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import {
  CAPTURE_BUCKET,
  CAPTURE_TYPES,
  capturePath,
  validateCapture,
} from "@/lib/tournaments/capture";
import { shakeInvalidField } from "@/lib/motion";

/**
 * Reporte del capitán. La captura, si la hay, se sube primero a la carpeta
 * del partido; Storage solo lo deja al capitán de un partido abierto.
 */
export function ReportForm({
  matchId,
  children,
}: {
  matchId: number;
  children: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(reportResult, {});
  const [shown, showLocal] = useFormMessage(state);
  const [uploading, startUpload] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.delete("captura");
    const file = fileRef.current?.files?.[0];
    const invalid = file && validateCapture(file);
    showLocal(invalid);
    if (invalid) return;
    if (!file) {
      startTransition(() => formAction(formData));
      return;
    }

    startUpload(async () => {
      const path = capturePath(matchId, file.type, crypto.randomUUID());
      const { error } = await createClient()
        .storage.from(CAPTURE_BUCKET)
        .upload(path, file, { contentType: file.type });
      if (error) {
        showLocal("No se pudo subir la captura. Inténtalo de nuevo.");
        return;
      }
      formData.set("captura_ruta", path);
      startTransition(() => formAction(formData));
    });
  }

  const busy = pending || uploading;
  return (
    <form onSubmit={submit} className="grid gap-4" onInvalidCapture={shakeInvalidField}>
      {children}
      <div className="grid gap-2">
        <Label htmlFor="captura">Captura del resultado (opcional)</Label>
        <input
          ref={fileRef}
          id="captura"
          name="captura"
          type="file"
          accept={CAPTURE_TYPES.join(",")}
          aria-describedby="captura_ayuda"
          className="w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-foreground"
        />
        <p id="captura_ayuda" className="text-xs text-muted-foreground">
          PNG, JPEG o WebP de hasta 2 MB. Solo la ven los capitanes del partido
          y los admins; ayuda si los reportes no coinciden.
        </p>
      </div>
      <FormMessage {...shown} attempt={shown} />
      <Button type="submit" disabled={busy}>
        {busy ? "Enviando…" : "Enviar resultado"}
      </Button>
    </form>
  );
}
