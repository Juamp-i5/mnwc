import { cn } from "@/lib/utils";

/**
 * Casilla nativa (sigue siendo un `input type="checkbox"` dentro de su
 * `label`) con la palomita dibujada: se traza al marcar (200 ms) y se borra
 * más rápido al desmarcar. Con movimiento reducido no se traza: aparece con
 * un fundido. `className` va en la envoltura, para alinearla con el texto.
 */
export function Checkbox({
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <span className={cn("relative inline-grid size-4 shrink-0 place-items-center", className)}>
      <input
        type="checkbox"
        className={cn(
          "peer col-start-1 row-start-1 size-4 cursor-pointer appearance-none rounded-[4px] border border-muted-foreground bg-transparent",
          "transition-colors duration-150 ease-out hover:border-foreground",
          "checked:border-primary checked:bg-primary checked:hover:border-primary",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
        {...props}
      />
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className={cn(
          "pointer-events-none col-start-1 row-start-1 size-3.5 text-primary-foreground",
          "opacity-0 [stroke-dashoffset:1] peer-checked:opacity-100 peer-checked:[stroke-dashoffset:0]",
          "transition-[stroke-dashoffset,opacity] duration-100 ease-out peer-checked:duration-200",
          "motion-reduce:[stroke-dashoffset:0]",
        )}
      >
        <path
          d="M3.5 8.5 6.5 11.5 12.5 4.5"
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={1}
        />
      </svg>
    </span>
  );
}
