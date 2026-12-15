"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import {
  conversationIdSchema,
  messageSchema,
  reportSchema,
  scrimTargetSchema,
  teamTargetSchema,
  usernameTargetSchema,
} from "@/lib/messages/schemas";
import { createClient } from "@/lib/supabase/server";

// La base vuelve a comprobar quién puede abrir, leer y escribir cada conversación.

const INVALID: FormState = { error: "Los datos no son válidos." };

/** Lleva a la conversación abierta o explica por qué no se pudo. */
function goTo(result: {
  data: number | null;
  error: { code: string; message: string } | null;
}): FormState {
  if (result.error) return { error: databaseErrorMessage(result.error) };
  redirect(`/mensajes/${result.data}`);
}

export async function openDirect(_state: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const parsed = usernameTargetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  return goTo(
    await supabase.rpc("abrir_conversacion_directa", {
      p_nombre_usuario: parsed.data.nombre_usuario,
    }),
  );
}

export async function openTeamChat(_state: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const parsed = teamTargetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  return goTo(
    await supabase.rpc("abrir_conversacion_equipo", { p_equipo_id: parsed.data.equipo_id }),
  );
}

export async function openScrimChat(_state: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const parsed = scrimTargetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  return goTo(
    await supabase.rpc("abrir_conversacion_scrim", { p_scrim_id: parsed.data.scrim_id }),
  );
}

export async function sendMessage(_state: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const parsed = messageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("enviar_mensaje", {
    p_conversacion_id: parsed.data.conversacion_id,
    p_texto: parsed.data.texto,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/mensajes", "layout");
  return { success: "Enviado." };
}

/** Marca leída la conversación abierta; sin respuesta que mostrar. */
export async function markConversationRead(conversationId: number) {
  await requireProfile();
  const parsed = conversationIdSchema.safeParse({ conversacion_id: conversationId });
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.rpc("marcar_conversacion_leida", {
    p_conversacion_id: parsed.data.conversacion_id,
  });
}

export async function blockPlayer(_state: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const parsed = usernameTargetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("bloquear_jugador", {
    p_nombre_usuario: parsed.data.nombre_usuario,
  });
  if (error) return { error: databaseErrorMessage(error) };
  revalidatePath("/mensajes", "layout");
  return { success: "Bloqueado. Ya no se pueden escribir." };
}

export async function unblockPlayer(_state: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const parsed = usernameTargetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("desbloquear_jugador", {
    p_nombre_usuario: parsed.data.nombre_usuario,
  });
  if (error) return { error: databaseErrorMessage(error) };
  revalidatePath("/mensajes", "layout");
  return { success: "Desbloqueado." };
}

/** Abre un ticket de reporte con la conversación adjunta y lleva a él. */
export async function reportConversation(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = reportSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: ticketId, error } = await supabase.rpc("reportar_conversacion", {
    p_conversacion_id: parsed.data.conversacion_id,
    p_texto: parsed.data.motivo,
  });
  if (error) return { error: databaseErrorMessage(error) };
  revalidatePath("/soporte", "layout");
  redirect(`/soporte/${ticketId}`);
}
