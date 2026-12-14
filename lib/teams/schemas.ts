import { z } from "zod";
import { usernameSchema } from "@/lib/profile/username";

export const MEMBER_TYPES = {
  titular: "Titular",
  suplente: "Suplente",
  staff: "Staff",
} as const;

export const GAME_ROLES = {
  top: "Top",
  jungla: "Jungla",
  mid: "Mid",
  adc: "ADC",
  support: "Support",
  coach: "Coach",
  fill: "Fill",
} as const;

/** Además de los que se asignan: quien entra por enlace queda sin asignar. */
export const ROSTER_TYPES = { ...MEMBER_TYPES, sin_asignar: "Sin asignar" } as const;

export type MemberType = keyof typeof MEMBER_TYPES;
export type RosterType = keyof typeof ROSTER_TYPES;
export type GameRole = keyof typeof GAME_ROLES;

const NAME_MESSAGE = "El nombre debe tener entre 3 y 40 caracteres.";
const ROLE_MESSAGE = "Elige un rol de juego.";

const membership = {
  tipo: z.enum(Object.keys(MEMBER_TYPES) as MemberType[], {
    error: "Elige un tipo de jugador.",
  }),
  // Un select vacío envía "" y uno ausente, null.
  rol_juego: z.preprocess(
    (value) => value || undefined,
    z
      .enum(Object.keys(GAME_ROLES) as GameRole[], { error: ROLE_MESSAGE })
      .optional(),
  ),
};

type Membership = { tipo: MemberType; rol_juego?: GameRole };

// Igual que las restricciones *_rol_obligatorio_ck.
const hasRequiredRole = ({ tipo, rol_juego }: Membership) =>
  tipo === "staff" || rol_juego !== undefined;
const roleError = { error: ROLE_MESSAGE, path: ["rol_juego"] };

// Igual que equipos_nombre_ck; al crear y al cambiar el nombre.
const teamName = z
  .string({ error: "Escribe un nombre de equipo." })
  .trim()
  .min(3, NAME_MESSAGE)
  .max(40, NAME_MESSAGE);

/** Tipo y rol de juego, con el rol obligatorio salvo en staff. */
export const membershipSchema = z.object(membership).refine(hasRequiredRole, roleError);

export const teamSchema = z
  .object({ nombre: teamName, ...membership })
  .refine(hasRequiredRole, roleError);

export const idSchema = z.coerce.number().int().positive();

export const renameTeamSchema = z.object({ equipo_id: idSchema, nombre: teamName });

// Igual que enlaces_invitacion_equipos_codigo_ck.
export const inviteCodeSchema = z.string().regex(/^[0-9a-f]{32}$/);

/** Entradas por enlace (decidido con Carlos, 12 dic 2026); la base lo exige. */
export const INVITE_LINK_MAX_ENTRIES = 20;

/** Cuándo caduca un enlace; supuesto: estas opciones, 7 días por defecto. */
export const INVITE_LINK_EXPIRY_OPTIONS = [
  { value: "1", label: "En 1 día" },
  { value: "7", label: "En 7 días" },
  { value: "30", label: "En 30 días" },
  { value: "nunca", label: "Sin caducidad" },
] as const;

/** Los días hasta que caduca, o null si no caduca. Como crear_enlace_invitacion. */
export const inviteLinkExpirySchema = z
  .enum(["1", "7", "30", "nunca"], { error: "Elige 1, 7 o 30 días, o sin caducidad." })
  .nullable()
  .transform((value) => (value === null ? 7 : value === "nunca" ? null : Number(value)));

// Un campo vacío envía "": no hay contrato de ese tipo.
const empty = (value: unknown) => (value === "" ? null : value);

export const invitationSchema = z
  .object({
    equipo_id: idSchema,
    nombre_usuario: usernameSchema,
    ...membership,
    // Opcional: por ejemplo, al invitar desde su ficha de fichaje.
    nota: z
      .string()
      .trim()
      .max(500, "La nota debe tener hasta 500 caracteres.")
      .optional()
      .transform((value) => value || null),
    // El contrato, opcional e informativo: hasta una fecha o por torneos.
    contrato_hasta: z.preprocess(
      empty,
      z.iso
        .date({ error: "Escribe una fecha válida para el contrato." })
        // La base lo vuelve a exigir con su propio día.
        .refine((value) => value > new Date().toISOString().slice(0, 10), {
          error: "El contrato debe terminar después de hoy.",
        })
        .nullish()
        .transform((value) => value ?? null),
    ),
    // Igual que invitaciones_equipos_contrato_torneos_ck.
    contrato_torneos: z.preprocess(
      empty,
      z.coerce
        .number({ error: "El contrato es de 1 a 20 torneos." })
        .int("El contrato es de 1 a 20 torneos.")
        .min(1, "El contrato es de 1 a 20 torneos.")
        .max(20, "El contrato es de 1 a 20 torneos.")
        .nullish()
        .transform((value) => value ?? null),
    ),
  })
  .refine(hasRequiredRole, roleError)
  // Igual que invitaciones_equipos_contrato_ck.
  .refine(
    ({ contrato_hasta, contrato_torneos }) => !contrato_hasta || !contrato_torneos,
    { error: "Elige un contrato por fecha o por torneos, no los dos.", path: ["contrato_hasta"] },
  );

export const memberSchema = z.object({
  equipo_id: idSchema,
  perfil_id: z.uuid(),
});

export const memberRoleSchema = memberSchema
  .extend(membership)
  .refine(hasRequiredRole, roleError);
