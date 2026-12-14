import { z } from "zod";
import { LANGUAGE_CODES } from "@/lib/profile/details";
import { isServerCode, type ServerCode } from "@/lib/riot/servers";
import {
  GAME_ROLES,
  idSchema,
  membershipSchema,
  type GameRole,
  type MemberType,
} from "@/lib/teams/schemas";
import { rank } from "@/lib/tournaments/schemas";

/** Los de anuncios_equipos_roles_ck y fichas_jugadores_roles_ck. */
export const TRANSFER_ROLES = {
  top: "Top",
  jungla: "Jungla",
  mid: "Mid",
  adc: "ADC",
  support: "Support",
  fill: "Fill",
  coach: "Coach",
  staff: "Staff",
  manager: "Manager",
} as const;

export type TransferRole = keyof typeof TRANSFER_ROLES;

/** Los de fichas_jugadores_disponibilidad_ck. */
export const AVAILABILITY = {
  temprano: "Temprano",
  tarde: "Tarde",
  noche: "Noche",
  entre_semana: "Entre semana",
  fin_de_semana: "Fines de semana",
} as const;

export type Availability = keyof typeof AVAILABILITY;

const role = z.enum(Object.keys(TRANSFER_ROLES) as TransferRole[], {
  error: "Elige roles de la lista.",
});
const servers = z
  .array(z.custom<ServerCode>(isServerCode, "Elige servidores de la lista."))
  .min(1, "Elige al menos un servidor.");

/** Del formulario a publicar_anuncio_equipo. */
export const adSchema = z
  .object({
    equipo_id: idSchema,
    roles: z.array(role).min(1, "Elige al menos un rol."),
    servidores: servers,
    rango_min_id: rank,
    rango_max_id: rank,
    idiomas: z.array(z.enum(LANGUAGE_CODES, { error: "Elige idiomas de la lista." })),
    descripcion: z
      .string({ error: "Escribe qué buscan." })
      .trim()
      .min(1, "Escribe qué buscan.")
      .max(2000, "La descripción debe tener hasta 2000 caracteres."),
  })
  .refine(
    // Los ids de rangos van de menor a mayor.
    ({ rango_min_id: min, rango_max_id: max }) => !min || !max || min <= max,
    { error: "El rango mínimo no puede ser mayor que el máximo.", path: ["rango_max_id"] },
  );

/** Del formulario a publicar_ficha. roles llega en orden de prioridad. */
export const listingSchema = z.object({
  roles: z
    .array(z.string())
    .transform((values) => values.filter(Boolean))
    .pipe(
      z
        .array(role)
        .min(1, "Elige al menos tu rol principal.")
        .refine((values) => new Set(values).size === values.length, {
          error: "No repitas roles.",
        }),
    ),
  servidores: servers,
  disponibilidad: z.array(
    z.enum(Object.keys(AVAILABILITY) as Availability[], {
      error: "Elige tu disponibilidad de la lista.",
    }),
  ),
  nota: z
    .string()
    .trim()
    .max(500, "La nota debe tener hasta 500 caracteres.")
    .transform((value) => value || null),
});

/**
 * El lugar que se propone al invitar o aceptar a alguien por un rol de
 * Fichajes. El coach va como staff para no ocupar un lugar de titular.
 */
export function suggestedPlace(role: TransferRole): { type: MemberType; role: GameRole | null } {
  if (role === "coach") return { type: "staff", role };
  if (Object.hasOwn(GAME_ROLES, role)) return { type: "titular", role: role as GameRole };
  return { type: "staff", role: null };
}

const note = z
  .string()
  .trim()
  .max(500, "La nota debe tener hasta 500 caracteres.")
  .nullish()
  .transform((value) => value || null);

/** Del formulario a postularme_equipo. */
export const applicationSchema = z.object({
  equipo_id: idSchema,
  rol: role,
  nota: note,
});

/**
 * Del formulario a responder_postulacion_equipo. Aceptar pide el lugar en el
 * equipo; rechazar, nada más.
 */
export const answerSchema = z
  .object({
    postulacion_id: idSchema,
    aceptar: z.enum(["si", "no"]).transform((value) => value === "si"),
    tipo: z.unknown().optional(),
    rol_juego: z.unknown().optional(),
  })
  .transform((value, ctx) => {
    const { postulacion_id, aceptar } = value;
    if (!aceptar) return { postulacion_id, aceptar };
    const place = membershipSchema.safeParse({ tipo: value.tipo, rol_juego: value.rol_juego });
    if (!place.success) {
      ctx.addIssue({ code: "custom", message: place.error.issues[0].message });
      return z.NEVER;
    }
    return { postulacion_id, aceptar, ...place.data };
  });

const URL_PATTERN = /https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)]/g;

/**
 * Parte un texto en trozos y enlaces, para mostrar como enlace solo lo que
 * empieza con http:// o https://. Nunca otros esquemas (javascript:, data:).
 */
export function splitLinks(text: string): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[0], href: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
