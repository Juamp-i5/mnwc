import Image from "next/image";
import { cn } from "@/lib/utils";

/** Logo del equipo o, sin él, sus iniciales sobre un color fijo por nombre. */
export function TeamBadge({
  name,
  logoUrl,
  size = 28,
  className,
}: {
  name: string;
  logoUrl?: string | null;
  /** En píxeles; className debe dar el mismo tamaño si lo cambia. */
  size?: number;
  className?: string;
}) {
  const shared = cn("shrink-0 rounded-md", className);
  const style = { width: size, height: size };
  if (logoUrl) {
    return (
      // Sin optimizar: viene de Storage, ya limitada en tamaño.
      <Image
        src={logoUrl}
        alt=""
        width={size}
        height={size}
        unoptimized
        style={style}
        className={cn(shared, "object-cover")}
      />
    );
  }
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: Math.max(10, Math.round(size * 0.38)) }}
      className={cn(shared, "grid place-items-center bg-secondary font-bold text-secondary-foreground")}
    >
      {initials(name)}
    </span>
  );
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1 ? words[0][0] + words[1][0] : name.trim().slice(0, 2);
  return letters.toUpperCase();
}
