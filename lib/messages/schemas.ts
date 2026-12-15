import { z } from "zod";
import { idSchema } from "@/lib/teams/schemas";

export const messageSchema = z.object({
  conversacion_id: idSchema,
  texto: z
    .string({ error: "Escribe tu mensaje." })
    .trim()
    .min(1, "Escribe tu mensaje.")
    .max(2000, "El mensaje debe tener hasta 2000 caracteres."),
});

/** A quién escribir o bloquear; la base comprueba que exista. */
export const usernameTargetSchema = z.object({
  nombre_usuario: z.string().trim().min(1).max(30),
});

export const conversationIdSchema = z.object({ conversacion_id: idSchema });
export const teamTargetSchema = z.object({ equipo_id: idSchema });
export const scrimTargetSchema = z.object({ scrim_id: idSchema });

/** Quién le puede escribir: igual que preferencias_mensajes_directos_ck. */
export const DIRECT_MESSAGES_OPTIONS = [
  { value: "todos", label: "Todos los jugadores" },
  {
    value: "relacionados",
    label:
      "Solo con quien tengo relación (mi equipo, una scrim, un duo o una invitación)",
  },
] as const;

export const directMessagesSchema = z.enum(["todos", "relacionados"], {
  error: "Elige quién te puede escribir.",
});

/** Reportar una conversación: el motivo es el primer mensaje del ticket. */
export const reportSchema = z.object({
  conversacion_id: idSchema,
  motivo: z
    .string({ error: "Cuenta qué pasó." })
    .trim()
    .min(1, "Cuenta qué pasó.")
    .max(2000, "El motivo debe tener hasta 2000 caracteres."),
});
