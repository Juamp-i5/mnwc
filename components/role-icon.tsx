import { Briefcase, ClipboardList, Shuffle, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/*
  Íconos de posición del cliente de League of Legends (CommunityDragon,
  rcp-fe-lol-static-assets/svg/position-*.svg), pintados con currentColor.
  La parte tenue es la que el cliente dibuja a media opacidad.
*/
const ICONS = {
  top: (
    <>
      <path opacity=".45" d="M21,14H14v7h7V14Zm5-3V26L11.014,26l-4,4H30V7.016Z" />
      <polygon points="4 4 4.003 28.045 9 23 9 9 23 9 28.045 4.003 4 4" />
    </>
  ),
  jungla: (
    <path d="M25,3c-2.128,3.3-5.147,6.851-6.966,11.469A42.373,42.373,0,0,1,20,20a27.7,27.7,0,0,1,1-3C21,12.023,22.856,8.277,25,3ZM13,20c-1.488-4.487-4.76-6.966-9-9,3.868,3.136,4.422,7.52,5,12l3.743,3.312C14.215,27.917,16.527,30.451,17,31c4.555-9.445-3.366-20.8-8-28C11.67,9.573,13.717,13.342,13,20Zm8,5a15.271,15.271,0,0,1,0,2l4-4c0.578-4.48,1.132-8.864,5-12C24.712,13.537,22.134,18.854,21,25Z" />
  ),
  mid: (
    <>
      <path opacity=".45" d="M30,12.968l-4.008,4L26,26H17l-4,4H30ZM16.979,8L21,4H4V20.977L8,17,8,8h8.981Z" />
      <polygon points="25 4 4 25 4 30 9 30 30 9 30 4 25 4" />
    </>
  ),
  adc: (
    <>
      <path opacity=".45" d="M13,20h7V13H13v7ZM4,4V26.984l3.955-4L8,8,22.986,8l4-4H4Z" />
      <polygon points="29.997 5.955 25 11 25 25 11 25 5.955 29.997 30 30 29.997 5.955" />
    </>
  ),
  support: (
    <path d="M26,13c3.535,0,8-4,8-4H23l-3,3,2,7,5-2-3-4h2ZM22,5L20.827,3H13.062L12,5l5,6Zm-5,9-1-1L13,28l4,3,4-3L18,13ZM11,9H0s4.465,4,8,4h2L7,17l5,2,2-7Z" />
  ),
};

export type PositionRole = keyof typeof ICONS;

export function hasRoleIcon(role: string): role is PositionRole {
  return Object.hasOwn(ICONS, role);
}

/** Los roles sin posición en el mapa llevan un ícono genérico. */
const OTHER_ICONS: Record<string, LucideIcon> = {
  fill: Shuffle,
  coach: ClipboardList,
  staff: Users,
  manager: Briefcase,
};

/** Ícono de la posición o, para fill, coach, staff y manager, uno genérico. */
export function RoleIcon({ role, className }: { role: string; className?: string }) {
  if (!hasRoleIcon(role)) {
    const Icon = OTHER_ICONS[role];
    return Icon ? (
      <Icon aria-hidden strokeWidth={2.25} className={cn("size-[18px] shrink-0", className)} />
    ) : null;
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 34 34"
      fill="currentColor"
      className={cn("size-[18px] shrink-0", className)}
    >
      {ICONS[role]}
    </svg>
  );
}

/** El rol con su ícono: «[ícono] Jungla». El texto va escrito: el ícono es decorativo. */
export function RoleLabel({
  role,
  children,
  className,
}: {
  role: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap", className)}>
      <RoleIcon role={role} className="size-[1.1em]" />
      {children}
    </span>
  );
}
