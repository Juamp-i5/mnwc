import { countryName } from "@/lib/profile/details";
import { cn } from "@/lib/utils";

/**
 * Bandera del país (flag-icons, SVG 4:3). Decorativa: el nombre del país va
 * escrito al lado; con `labelled`, la bandera sola lo lleva para lectores.
 */
export function Flag({
  code,
  labelled = false,
  className,
}: {
  code: string;
  labelled?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        `fi fi-${code.toLowerCase()} shrink-0 rounded-[2px] shadow-[0_0_0_1px_hsl(var(--border))]`,
        className,
      )}
      {...(labelled
        ? { role: "img", "aria-label": countryName(code) }
        : { "aria-hidden": true })}
    />
  );
}
