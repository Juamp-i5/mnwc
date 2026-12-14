"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type FormState } from "@/lib/form-state";
import { EASE_OUT, prefersReducedMotion, shake } from "@/lib/motion";

/**
 * Para formularios que validan o suben algo antes de llamar al servidor.
 * `showLocal(error)` muestra un error propio (o nada, al empezar un intento)
 * en lugar del último mensaje del servidor, hasta que el servidor responda
 * otra vez. Cada llamada es un intento nuevo, así el movimiento se repite y
 * un mensaje viejo no vuelve a aparecer como si fuera de este intento.
 */
export function useFormMessage(state: FormState) {
  const [local, setLocal] = useState<{ over: FormState; message: FormState }>();
  // showLocal se llama a veces después de un await (subir un archivo): el
  // estado de su closure puede ser viejo, así que se toma el del último render.
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);
  const shown = local?.over === state ? local.message : state;
  function showLocal(error?: string) {
    setLocal({ over: latest.current, message: error ? { error } : {} });
  }
  return [shown, showLocal] as const;
}

/**
 * El resultado de enviar un formulario. El éxito entra con una palomita que
 * se dibuja; el error, con una sacudida corta. Ver «Movimiento» en DESIGN.md.
 */
export function FormMessage({
  error,
  success,
  attempt,
}: {
  error?: string;
  success?: string;
  /**
   * El estado que devolvió el envío (cambia en cada uno). Sirve para repetir
   * el movimiento aunque el mensaje sea igual al anterior.
   */
  attempt?: unknown;
}) {
  const errorRef = useRef<HTMLSpanElement>(null);
  const checkRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    if (error && errorRef.current) shake(errorRef.current);
  }, [error, attempt]);

  useEffect(() => {
    const check = checkRef.current;
    if (!success || !check) return;
    // Con movimiento reducido no se dibuja: aparece con un fundido.
    check.animate(
      prefersReducedMotion()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
      { duration: 300, delay: 60, easing: EASE_OUT, fill: "backwards" },
    );
  }, [success, attempt]);

  return (
    <p aria-live="polite" className="text-sm">
      {error ? (
        <span ref={errorRef} className="inline-block text-red-700 dark:text-red-400">
          {error}
        </span>
      ) : success ? (
        <span className="inline-flex items-start gap-1.5">
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="mt-0.5 size-4 shrink-0 text-available"
          >
            <path
              ref={checkRef}
              d="M3.5 8.5 6.5 11.5 12.5 4.5"
              pathLength={1}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={1}
            />
          </svg>
          {success}
        </span>
      ) : null}
    </p>
  );
}
