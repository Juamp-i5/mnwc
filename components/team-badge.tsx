import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * El logo del equipo tal cual, sin recuadro. Sin logo, un escudo con sus
 * iniciales.
 */
export function TeamBadge({
  name,
  logoUrl,
  size = 28,
  className,
}: {
  name: string;
  logoUrl?: string | null;
  /** En píxeles. */
  size?: number;
  className?: string;
}) {
  if (logoUrl) {
    return (
      // Sin optimizar: viene de Storage, ya limitado en tamaño.
      <Image
        src={logoUrl}
        alt=""
        width={size}
        height={size}
        unoptimized
        style={{ width: size, height: size }}
        className={cn("shrink-0 object-contain", className)}
      />
    );
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      style={{ width: size, height: size }}
      className={cn("shrink-0", className)}
    >
      <path
        d="M12 1.6 3.5 4.7v6.4c0 5.4 3.6 9.9 8.5 11.3 4.9-1.4 8.5-5.9 8.5-11.3V4.7z"
        className="fill-secondary stroke-border"
        strokeWidth="0.8"
      />
      <text
        x="12"
        y="13.4"
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-secondary-foreground font-bold"
        style={{ fontSize: initials(name).length > 1 ? 7 : 8.5 }}
      >
        {initials(name)}
      </text>
    </svg>
  );
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1 ? words[0][0] + words[1][0] : name.trim().slice(0, 2);
  return letters.toUpperCase();
}
