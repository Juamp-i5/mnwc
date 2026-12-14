"use client";

import { useEffect, useRef } from "react";

/**
 * Un número que da un pequeño salto cuando cambia: en la misma página
 * (el servidor lo vuelve a pintar) o desde la última vez que se vio en esta
 * pestaña (se recuerda por `memoryKey`). La primera vez no se anima. Con
 * movimiento reducido no salta: aparece con un fundido. Ver «Movimiento» en
 * DESIGN.md.
 */
export function CountPop({
  value,
  memoryKey,
  children = value,
}: {
  value: number;
  /** Único por contador, por ejemplo `inscritos:<id del torneo>`. */
  memoryKey: string;
  /** Lo que se ve, si no es el número tal cual (por ejemplo «99+»). */
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const key = `mnwc:contador:${memoryKey}`;
    let previous: string | null = null;
    try {
      previous = sessionStorage.getItem(key);
      sessionStorage.setItem(key, String(value));
    } catch {
      // Sin almacenamiento (ventana privada, bloqueado): no se anima.
    }
    if (previous === null || Number(previous) === value || !ref.current) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current.animate(
      reduced
        ? [{ opacity: 0.3 }, { opacity: 1 }]
        : [{ transform: "scale(1)" }, { transform: "scale(1.3)", offset: 0.35 }, { transform: "scale(1)" }],
      // La curva es `ease-out` de tailwind.config.ts.
      { duration: 300, delay: 150, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "backwards" },
    );
  }, [value, memoryKey]);

  return (
    <span ref={ref} className="inline-block tabular-nums">
      {children}
    </span>
  );
}
