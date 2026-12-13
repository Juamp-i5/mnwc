import "flag-icons/css/flag-icons.min.css";
import { countryName } from "@/lib/profile/details";
import { cn } from "@/lib/utils";

/**
 * Bandera del país en horizontal (flag-icons 4:3) con esquinas redondeadas.
 * El tamaño va en style con su proporción, para que no se estire. Decorativa:
 * el nombre del país va escrito al lado; con `labelled`, la bandera sola lo
 * lleva para lectores de pantalla.
 */
export function Flag({
  code,
  labelled = false,
  height = 15,
  className,
}: {
  code: string;
  labelled?: boolean;
  /** Alto en píxeles; el ancho sale de la proporción 4:3. */
  height?: number;
  className?: string;
}) {
  return (
    <span
      style={{
        width: Math.round((height * 4) / 3),
        height,
        // En línea: el CSS de flag-icons puede cargar después y pondría "contain".
        backgroundSize: "cover",
      }}
      className={cn(
        `fi fi-${code.toLowerCase()} inline-block shrink-0 rounded-[3px] bg-center shadow-[0_0_0_1px_hsl(var(--border))]`,
        className,
      )}
      {...(labelled
        ? { role: "img", "aria-label": countryName(code) }
        : { "aria-hidden": true })}
    />
  );
}
