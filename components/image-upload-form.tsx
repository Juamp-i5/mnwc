"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { type FormState } from "@/lib/form-state";
import { imagePath, IMAGE_TYPES, validateImage } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

/**
 * Sube la imagen a Storage y después la guarda con `action`. Sirve para logos,
 * fotos de perfil y portadas: cada una con su bucket, su carpeta y su campo.
 */
export function ImageUploadForm({
  action,
  bucket,
  folder,
  pathField,
  fields = {},
  maxBytes,
  id,
  label,
  help,
  noun,
  hasImage,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  bucket: string;
  /** La carpeta donde la política de Storage deja subir. */
  folder: number | string;
  /** El campo con la ruta; sin él, `action` quita la imagen. */
  pathField: string;
  fields?: Record<string, string | number>;
  maxBytes: number;
  id: string;
  label: string;
  help: string;
  /** "logo", "foto", "portada": para los botones. */
  noun: string;
  hasImage: boolean;
}) {
  const [state, updateAction] = useActionState(action, {});
  const [uploadError, setUploadError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function save(path?: string) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) formData.set(key, String(value));
    if (path) formData.set(pathField, path);
    updateAction(formData);
  }

  function upload(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = inputRef.current?.files?.[0];
    const invalid = file ? validateImage(file, maxBytes) : "Elige una imagen.";
    setUploadError(invalid);
    if (!file || invalid) return;

    startTransition(async () => {
      const path = imagePath(folder, file.type, crypto.randomUUID());
      const { error } = await createClient()
        .storage.from(bucket)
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
        <Label htmlFor={id}>{label}</Label>
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={IMAGE_TYPES.join(",")}
          aria-describedby={`${id}_ayuda`}
          className="w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-foreground"
        />
        <p id={`${id}_ayuda`} className="text-xs text-muted-foreground">
          {help}
        </p>
      </div>
      <FormMessage {...(uploadError ? { error: uploadError } : state)} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando…" : hasImage ? `Cambiar ${noun}` : `Subir ${noun}`}
        </Button>
        {hasImage && (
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
            Quitar {noun}
          </Button>
        )}
      </div>
    </form>
  );
}
