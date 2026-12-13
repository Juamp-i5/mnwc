import { cn } from "@/lib/utils";

const HIDDEN = {
  /** Ícono: se encoge y se desenfoca mientras aparece el otro. */
  icon: "scale-50 blur-[3px]",
  /** Texto: el nuevo sube desde abajo y el anterior baja al irse. */
  text: "translate-y-1.5 blur-[2px]",
} as const;

/**
 * Cambia un contenido por otro en el mismo lugar, como «Copiar» por
 * «Copiado». Todos ocupan la misma celda, así que el ancho es el del más
 * largo y nada de alrededor se mueve. Los ocultos quedan fuera del árbol de
 * accesibilidad; el aviso del cambio lo da quien usa el componente.
 */
export function Swap<T extends string>({
  value,
  items,
  kind = "icon",
  className,
}: {
  /** La llave del contenido visible. */
  value: T;
  items: Record<T, React.ReactNode>;
  kind?: keyof typeof HIDDEN;
  className?: string;
}) {
  return (
    <span className={cn("inline-grid place-items-center", className)}>
      {(Object.entries(items) as [T, React.ReactNode][]).map(([key, node]) => {
        const shown = key === value;
        return (
          <span
            key={key}
            aria-hidden={shown ? undefined : true}
            className={cn(
              "col-start-1 row-start-1 inline-flex items-center gap-1.5",
              "transition-[opacity,transform,filter] duration-200 ease-out",
              "motion-reduce:transform-none motion-reduce:blur-none",
              shown ? "opacity-100" : cn("opacity-0", HIDDEN[kind]),
            )}
          >
            {node}
          </span>
        );
      })}
    </span>
  );
}
