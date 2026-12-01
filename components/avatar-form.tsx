"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { updateAvatar } from "@/app/perfil/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  AVATAR_BUCKET,
  AVATAR_TYPES,
  avatarPath,
  validateAvatar,
} from "@/lib/profile/avatar";
import { createClient } from "@/lib/supabase/client";

/** Sube la foto a la carpeta del usuario y después la guarda en su perfil. */
export function AvatarForm({
  userId,
  hasAvatar,
}: {
  userId: string;
  hasAvatar: boolean;
}) {
  const [state, updateAction] = useActionState(updateAvatar, {});
  const [uploadError, setUploadError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function save(path?: string) {
    const formData = new FormData();
    if (path) formData.set("avatar_ruta", path);
    updateAction(formData);
  }

  function upload(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = inputRef.current?.files?.[0];
    const invalid = file ? validateAvatar(file) : "Elige una imagen.";
    setUploadError(invalid);
    if (!file || invalid) return;

    startTransition(async () => {
      const path = avatarPath(userId, file.type, crypto.randomUUID());
      const { error } = await createClient()
        .storage.from(AVATAR_BUCKET)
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
        <Label htmlFor="avatar">Foto de perfil</Label>
        <input
          ref={inputRef}
          id="avatar"
          type="file"
          accept={AVATAR_TYPES.join(",")}
          aria-describedby="avatar_ayuda"
          className="w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-foreground"
        />
        <p id="avatar_ayuda" className="text-xs text-muted-foreground">
          PNG, JPEG o WebP de hasta 1 MB. Es pública.
        </p>
      </div>
      <FormMessage {...(uploadError ? { error: uploadError } : state)} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando…" : hasAvatar ? "Cambiar foto" : "Subir foto"}
        </Button>
        {hasAvatar && (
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
            Quitar foto
          </Button>
        )}
      </div>
    </form>
  );
}
