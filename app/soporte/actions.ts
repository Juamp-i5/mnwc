"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { openTicketSchema, replySchema, ticketIdSchema } from "@/lib/support/schemas";
import { createClient } from "@/lib/supabase/server";

// La base vuelve a comprobar quién puede ver, responder o cerrar cada ticket.

export async function openTicket(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = openTicketSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("abrir_ticket", {
    p_tipo: parsed.data.tipo,
    p_asunto: parsed.data.asunto,
    p_texto: parsed.data.texto,
    p_jugador_reportado: parsed.data.jugador_reportado ?? undefined,
    p_equipo_reportado: parsed.data.equipo_reportado ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/soporte", "layout");
  redirect(`/soporte/${id}`);
}

export async function replyTicket(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = replySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("responder_ticket", {
    p_ticket_id: parsed.data.ticket_id,
    p_texto: parsed.data.texto,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/soporte", "layout");
  return { success: "Mensaje enviado." };
}

export async function closeTicket(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = ticketIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Los datos no son válidos." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cerrar_ticket", {
    p_ticket_id: parsed.data.ticket_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/soporte", "layout");
  return { success: "Ticket cerrado." };
}
