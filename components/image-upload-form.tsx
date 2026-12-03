"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { FormMessage } from "@/components/form-message";
import { type CropSource, ImageCropper } from "@/components/image-cropper";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cropRect, type CropState, outputSize, SOURCE_MAX_BYTES } from "@/lib/crop";
import { type FormState } from "@/lib/form-state";
import { imagePath, IMAGE_TYPES, validateImage } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

type Crop = {
  /** Ancho entre alto, p. ej. 1 para una foto cuadrada. */
  aspect: number;
  /** Ancho máximo de la imagen que se sube, en px. */
  width: number;
  round?: boolean;
};

/** Dibuja el recorte en un canvas y lo devuelve en el mismo formato. */
function cropToBlob(source: CropSource, type: string, state: CropState, crop: Crop) {
  const { naturalWidth: width, naturalHeight: height } = source.image;
  const rect = cropRect({ width, height }, crop.aspect, state);
  const size = outputSize(rect, crop.width);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  context?.drawImage(
    source.image,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    size.width,
    size.height,
  );
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/**
 * Sube la imagen a Storage y después la guarda con `action`. Sirve para logos,
 * fotos de perfil y portadas: cada una con su bucket, su carpeta y su campo.
 * Con `crop`, antes de subirla se abre una ventana para recortarla.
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
  crop,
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
  crop?: Crop;
}) {
  const [state, updateAction] = useActionState(action, {});
  const [uploadError, setUploadError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<CropSource>();

  function save(path?: string) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) formData.set(key, String(value));
    if (path) formData.set(pathField, path);
    updateAction(formData);
  }

  function closeCropper() {
    if (source) URL.revokeObjectURL(source.url);
    setSource(undefined);
  }

  /** Con recorte, abre la ventana; sin él, sube el archivo tal cual. */
  async function start() {
    const file = inputRef.current?.files?.[0];
    const invalid = file
      ? validateImage(file, crop ? SOURCE_MAX_BYTES : maxBytes)
      : "Elige una imagen.";
    setUploadError(invalid);
    if (!file || invalid) return;
    if (!crop) return send(file);

    const url = URL.createObjectURL(file);
    const image = await loadImage(url);
    if (!image) {
      URL.revokeObjectURL(url);
      setUploadError("No se pudo abrir la imagen. Prueba con otra.");
      return;
    }
    setSource({ url, image });
  }

  async function sendCrop(state: CropState) {
    const file = inputRef.current?.files?.[0];
    if (!source || !file || !crop) return;
    const blob = await cropToBlob(source, file.type, state, crop);
    closeCropper();
    // Si el navegador no sabe crear ese formato, toBlob devuelve PNG.
    const invalid = blob
      ? validateImage(blob, maxBytes)
      : "No se pudo recortar la imagen. Prueba con otra.";
    setUploadError(invalid);
    if (blob && !invalid) send(blob);
  }

  function send(image: Blob) {
    startTransition(async () => {
      const path = imagePath(folder, image.type, crypto.randomUUID());
      const { error } = await createClient()
        .storage.from(bucket)
        .upload(path, image, { contentType: image.type });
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
    <form
      onSubmit={(event) => {
        event.preventDefault();
        start();
      }}
      className="grid gap-3"
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={IMAGE_TYPES.join(",")}
          aria-describedby={`${id}_ayuda`}
          onChange={crop ? start : undefined}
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
      {source && crop && (
        <ImageCropper
          key={source.url}
          source={source}
          aspect={crop.aspect}
          round={crop.round ?? false}
          noun={noun}
          onApply={sendCrop}
          onCancel={closeCropper}
        />
      )}
    </form>
  );
}
