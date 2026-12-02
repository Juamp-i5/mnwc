"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cropRect, type CropState, initialCrop, MAX_ZOOM, panCrop, zoomCrop } from "@/lib/crop";
import { cn } from "@/lib/utils";

export type CropSource = { url: string; image: HTMLImageElement };

const STEP_PX = 10;
const ZOOM_STEP = 0.25;

/**
 * El encuadre de una imagen en una ventana que se abre al montarse: se arrastra
 * para moverla y se acerca con la barra o el teclado. `onApply` recibe el
 * encuadre elegido; Esc o «Cancelar» llaman a `onCancel`.
 */
export function ImageCropper({
  source,
  aspect,
  round,
  noun,
  onApply,
  onCancel,
}: {
  source: CropSource;
  aspect: number;
  /** Muestra la guía circular, como se verá la foto. */
  round: boolean;
  noun: string;
  onApply: (state: CropState) => void;
  onCancel: () => void;
}) {
  const image = { width: source.image.naturalWidth, height: source.image.naturalHeight };
  const [state, setState] = useState(() => initialCrop(image));
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const rect = cropRect(image, aspect, state);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function pan(dx: number, dy: number) {
    const width = viewportRef.current?.getBoundingClientRect().width ?? 1;
    setState((current) => panCrop(image, aspect, current, dx, dy, width));
  }

  function zoom(value: number) {
    setState((current) => zoomCrop(image, aspect, current, value));
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const step = event.shiftKey ? STEP_PX * 4 : STEP_PX;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => pan(step, 0),
      ArrowRight: () => pan(-step, 0),
      ArrowUp: () => pan(0, step),
      ArrowDown: () => pan(0, -step),
      "+": () => zoom(state.zoom + ZOOM_STEP),
      "=": () => zoom(state.zoom + ZOOM_STEP),
      "-": () => zoom(state.zoom - ZOOM_STEP),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-background p-6 text-foreground backdrop:bg-black/60"
    >
      <div className="grid gap-4">
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          Recorta tu {noun}
        </h2>
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          Arrastra la imagen para encuadrarla y usa el zoom para acercarla. Con el
          teclado: flechas para mover, + y − para acercar o alejar.
        </p>
        <div
          ref={viewportRef}
          tabIndex={0}
          role="group"
          aria-label="Encuadre"
          aria-describedby={`${id}-help`}
          onKeyDown={onKeyDown}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            dragRef.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            const last = dragRef.current;
            if (!last) return;
            dragRef.current = { x: event.clientX, y: event.clientY };
            pan(event.clientX - last.x, event.clientY - last.y);
          }}
          onPointerUp={() => (dragRef.current = null)}
          onPointerCancel={() => (dragRef.current = null)}
          style={{ aspectRatio: aspect }}
          className="relative mx-auto w-full max-w-72 cursor-grab touch-none select-none overflow-hidden rounded-md bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:cursor-grabbing"
        >
          {/* Sin optimizar: es el archivo local, antes de subirlo. */}
          <Image
            src={source.url}
            alt=""
            width={image.width}
            height={image.height}
            unoptimized
            draggable={false}
            className="pointer-events-none absolute max-w-none"
            style={{
              left: `${(-rect.x / rect.width) * 100}%`,
              top: `${(-rect.y / rect.height) * 100}%`,
              width: `${(image.width / rect.width) * 100}%`,
              height: `${(image.height / rect.height) * 100}%`,
            }}
          />
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 border border-white/70",
              round && "rounded-full shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]",
            )}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-zoom`}>Zoom</Label>
          <input
            id={`${id}-zoom`}
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={state.zoom}
            onChange={(event) => zoom(Number(event.target.value))}
            className="w-full accent-primary"
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => onApply(state)}>
            Guardar {noun}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
