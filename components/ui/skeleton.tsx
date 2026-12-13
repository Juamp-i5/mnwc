import { Suspense } from "react";
import { cn } from "@/lib/utils";

/*
  Carga de las páginas: mientras llega una parte, se ve su forma (encabezados,
  tarjetas, filas) con un brillo lento que cruza toda la pantalla a la vez. El
  brillo vive en app/globals.css (.skeleton) y se apaga con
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
 * y los lectores de pantalla oyen «Cargando…». La envoltura del esqueleto usa
 * `display: contents` para quedar en la rejilla del padre. El contenido que
 * llega no lleva envoltura: un elemento extra cambiaría la estructura de la
 * página (el h1 y su estado quedarían dentro de otro div).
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
      {children}
    </Suspense>
  );
}
