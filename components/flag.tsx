import { countryName } from "@/lib/profile/details";
import { cn } from "@/lib/utils";

/**
 * Bandera del país en círculo (flag-icons, versión cuadrada), del mismo
 * tamaño en todo el sitio. Decorativa: el nombre del país va escrito al lado;
 * con `labelled`, la bandera sola lo lleva para lectores de pantalla.
 */
export function Flag({
  code,
  labelled = false,
  size = 20,
  className,
}: {
  code: string;
  labelled?: boolean;
  /** En píxeles. Va en style: las clases de flag-icons fijan el ancho. */
  size?: number;
  className?: string;
}) {
  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        `fi fis fi-${code.toLowerCase()} inline-block shrink-0 rounded-full bg-cover ring-1 ring-border`,
        className,
      )}
      {...(labelled
        ? { role: "img", "aria-label": countryName(code) }
        : { "aria-hidden": true })}
    />
  );
}
