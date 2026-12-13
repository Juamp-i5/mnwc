import { Suspense } from "react";
import { cn } from "@/lib/utils";

/*
  Carga de las páginas: mientras llega una parte, se ve su forma (encabezados,
  tarjetas, filas) con un brillo lento que cruza toda la pantalla a la vez; al
  llegar, el contenido aparece con un fundido corto. El brillo y el fundido
  viven en app/globals.css (.skeleton y .reveal) y se apagan con
  prefers-reduced-motion.
*/

/** Un hueso del esqueleto: un bloque gris del tamaño de lo que va a llegar. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton h-4 rounded-md", className)} />;
}

/** Una tarjeta vacía con el borde y el radio de Card, para meter huesos dentro. */
export function SkeletonCard({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div aria-hidden className={cn("rounded-xl border bg-card", className)}>
      {children}
    </div>
  );
}

/**
 * Suspense con esqueleto: mientras carga, la región queda ocupada (aria-busy)
 * y los lectores de pantalla oyen «Cargando…»; al llegar, el contenido
 * aparece con un fundido. Las dos envolturas usan `display: contents`, así que
 * el esqueleto y el contenido quedan en la rejilla del padre como si no
 * estuvieran envueltos.
 */
export function Deferred({
  fallback,
  children,
}: {
  fallback: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="contents">
          <span className="sr-only">Cargando…</span>
          {fallback}
        </div>
      }
    >
      <div className="reveal">{children}</div>
    </Suspense>
  );
}
