"use client";

import { LoaderCircle, Pencil } from "lucide-react";
import {
  useActionState,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { FormMessage, useFormMessage } from "@/components/form-message";
import { type CropSource, ImageCropper } from "@/components/image-cropper";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cropRect, type CropState, outputSize, SOURCE_MAX_BYTES } from "@/lib/crop";
import { type FormState } from "@/lib/form-state";
import { imagePath, IMAGE_TYPES, validateImage } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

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

const noop = () => () => {};

function loadImage(url: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

type UploadOptions = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  bucket: string;
  /** La carpeta donde la política de Storage deja subir. */
  folder: number | string;
  /** El campo con la ruta; sin él, `action` quita la imagen. */
  pathField: string;
  fields?: Record<string, string | number>;
  maxBytes: number;
  /** "logo", "foto", "portada": para los botones. */
  noun: string;
  crop?: Crop;
};

/**
 * Sube la imagen a Storage y después la guarda con `action`. Sirve para logos,
 * fotos de perfil y portadas: cada una con su bucket, su carpeta y su campo.
 * Con `crop`, antes de subirla se abre una ventana para recortarla.
 */
function useImageUpload({
  action,
  bucket,
  folder,
  pathField,
  fields = {},
  maxBytes,
  noun,
  crop,
}: UploadOptions) {
  const [state, updateAction] = useActionState(action, {});
  const [shown, showLocal] = useFormMessage(state);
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
    // Así se puede volver a elegir el mismo archivo.
    if (inputRef.current) inputRef.current.value = "";
  }

  /** Con recorte, abre la ventana; sin él, sube el archivo tal cual. */
  async function start() {
    const file = inputRef.current?.files?.[0];
    const invalid = file
      ? validateImage(file, crop ? SOURCE_MAX_BYTES : maxBytes)
      : "Elige una imagen.";
    showLocal(invalid);
    if (!file || invalid) return;
    if (!crop) return send(file);

    const url = URL.createObjectURL(file);
    const image = await loadImage(url);
    if (!image) {
      URL.revokeObjectURL(url);
      showLocal("No se pudo abrir la imagen. Prueba con otra.");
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
    showLocal(invalid);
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
          showLocal("No se pudo subir la imagen. Inténtalo de nuevo.");
          return;
        }
        if (inputRef.current) inputRef.current.value = "";
        save(path);
      });
    });
  }

  function remove() {
    showLocal();
    startTransition(() => save());
  }

  const cropper =
    source && crop ? (
      <ImageCropper
        key={source.url}
        source={source}
        aspect={crop.aspect}
        round={crop.round ?? false}
        noun={noun}
        onApply={sendCrop}
        onCancel={closeCropper}
      />
    ) : null;

  return { inputRef, start, remove, pending, shown, cropper };
}

/** Un campo de archivo con sus botones, para formularios largos (portadas). */
export function ImageUploadForm({
  id,
  label,
  help,
  hasImage,
  ...options
}: UploadOptions & {
  id: string;
  label: string;
  help: string;
  hasImage: boolean;
}) {
  const { inputRef, start, remove, pending, shown, cropper } = useImageUpload(options);
  const { noun, crop } = options;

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
      <FormMessage {...shown} attempt={shown} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando…" : hasImage ? `Cambiar ${noun}` : `Subir ${noun}`}
        </Button>
        {hasImage && (
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={remove}>
            Quitar {noun}
          </Button>
        )}
      </div>
      {cropper}
    </form>
  );
}

/**
 * La imagen actual con un lápiz encima: al picarle se elige otra, y se sube en
 * cuanto se elige (y se recorta, si hay `crop`). No es un <form>: puede ir
 * dentro de otro formulario.
 */
export function ImagePicker({
  id,
  label,
  help,
  hasImage,
  round = false,
  children,
  ...options
}: UploadOptions & {
  id: string;
  /** El nombre del campo de archivo, p. ej. "Foto de perfil". */
  label: string;
  help: string;
  hasImage: boolean;
  round?: boolean;
  /** La imagen actual o su sustituto. */
  children: React.ReactNode;
}) {
  const { inputRef, start, remove, pending, shown, cropper } = useImageUpload(options);
  const { noun } = options;
  // Antes de hidratar, el lápiz no abriría nada.
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const shape = round ? "rounded-full" : "rounded-xl";

  return (
    <div className="grid w-fit justify-items-center gap-1.5">
      <div className="group relative">
        {children}
        <button
          type="button"
          disabled={pending || !hydrated}
          data-pending={pending || undefined}
          onClick={() => inputRef.current?.click()}
          aria-label={hasImage ? `Cambiar ${noun}` : `Subir ${noun}`}
          aria-describedby={`${id}_ayuda`}
          title={help}
          className={cn(
            "absolute inset-0 grid place-items-center bg-black/55 text-white opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[pending]:opacity-100",
            shape,
          )}
        >
          {pending ? (
            <LoaderCircle aria-hidden className="size-6 animate-spin motion-reduce:animate-none" />
          ) : (
            <Pencil aria-hidden className="size-6" />
          )}
        </button>
        {/* En pantallas táctiles no hay hover: el lápiz chico siempre se ve. */}
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-0.5 -right-0.5 grid size-7 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground transition-opacity group-hover:opacity-0"
        >
          <Pencil className="size-3.5" />
        </span>
      </div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        tabIndex={-1}
        aria-label={label}
        accept={IMAGE_TYPES.join(",")}
        onChange={start}
        className="sr-only"
      />
      <p id={`${id}_ayuda`} className="sr-only">
        {help}
      </p>
      {hasImage && (
        <button
          type="button"
          disabled={pending}
          onClick={remove}
          className="rounded px-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          Quitar {noun}
        </button>
      )}
      <div className="max-w-56 text-center">
        <FormMessage {...shown} attempt={shown} />
      </div>
      {cropper}
    </div>
  );
}
