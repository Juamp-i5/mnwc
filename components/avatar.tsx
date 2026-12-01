import Image from "next/image";
import { cn } from "@/lib/utils";

/** La foto del jugador o, sin ella, su inicial pintada. */
export function Avatar({
  url,
  username,
  size,
  className,
}: {
  url: string | null;
  username: string;
  /** En píxeles; className debe dar el mismo tamaño. */
  size: number;
  className?: string;
}) {
  const shared = cn("shrink-0 rounded-full border-2 border-feria-bermellon", className);
  if (url) {
    return (
      // Sin optimizar: viene de Storage, ya limitada a 1 MB.
      <Image
        src={url}
        alt={`Foto de ${username}`}
        width={size}
        height={size}
        unoptimized
        className={cn(shared, "object-cover")}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        shared,
        "grid place-items-center bg-feria-tablero font-display text-feria-lona",
      )}
    >
      {username.charAt(0).toUpperCase()}
    </span>
  );
}
