"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { updateLogo } from "@/app/equipos/admin-actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import {
  LOGO_BUCKET,
  LOGO_TYPES,
  logoPath,
  validateLogo,
} from "@/lib/teams/logo";

export function LogoForm({
  teamId,
  hasLogo,
}: {
  teamId: number;
  hasLogo: boolean;
}) {
  const [state, updateAction] = useActionState(updateLogo, {});
  const [uploadError, setUploadError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function save(path?: string) {
    const formData = new FormData();
    formData.set("equipo_id", String(teamId));
    if (path) formData.set("logo_ruta", path);
    updateAction(formData);
  }

  function upload(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = inputRef.current?.files?.[0];
    const invalid = file ? validateLogo(file) : "Elige una imagen.";
    setUploadError(invalid);
    if (!file || invalid) return;

    startTransition(async () => {
      const path = logoPath(teamId, file.type, crypto.randomUUID());
      const { error } = await createClient()
        .storage.from(LOGO_BUCKET)
        .upload(path, file, { contentType: file.type });
      startTransition(() => {
        if (error) {
          setUploadError("No se pudo subir la imagen. Inténtalo de nuevo.");
          return;
        }
        if (inputRef.current) inputRef.current.value = "";
        save(path);
      });
    });
  }

  return (
    <form onSubmit={upload} className="grid gap-3">
      <div className="grid gap-2">
        <Label htmlFor="logo">Logo</Label>
        <input
          ref={inputRef}
          id="logo"
          type="file"
          accept={LOGO_TYPES.join(",")}
          aria-describedby="logo_ayuda"
          className="w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-foreground"
        />
        <p id="logo_ayuda" className="text-xs text-muted-foreground">
          PNG, JPEG o WebP de hasta 1 MB. Es público.
        </p>
      </div>
      <FormMessage {...(uploadError ? { error: uploadError } : state)} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando…" : hasLogo ? "Cambiar logo" : "Subir logo"}
        </Button>
        {hasLogo && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setUploadError(undefined);
              startTransition(() => save());
            }}
          >
            Quitar logo
          </Button>
        )}
      </div>
    </form>
  );
}
