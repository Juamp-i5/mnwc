"use server";

import { revalidatePath } from "next/cache";
import {
  availabilitySchema,
  blockIdSchema,
  eventEditSchema,
  eventIdSchema,
  eventSchema,
} from "@/lib/calendar/schemas";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";

// La base vuelve a comprobar que quien llama administra el equipo.

/** El propietario o un manager agrega un evento al calendario del equipo. */
export async function createTeamEvent(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("crear_evento_equipo", {
    p_equipo_id: parsed.data.equipo_id,
    p_titulo: parsed.data.titulo,
    p_inicio_en: parsed.data.inicio_en,
    p_fin_en: parsed.data.fin_en,
    p_nota: parsed.data.nota ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Evento agregado." };
}

/** El propietario o un manager cambia un evento que aún no termina. */
export async function editTeamEvent(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = eventEditSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("editar_evento_equipo", {
    p_evento_id: parsed.data.evento_id,
    p_titulo: parsed.data.titulo,
    p_inicio_en: parsed.data.inicio_en,
    p_fin_en: parsed.data.fin_en,
    p_nota: parsed.data.nota ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Evento guardado." };
}

export async function deleteTeamEvent(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = eventIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Los datos no son válidos." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("borrar_evento_equipo", {
    p_evento_id: parsed.data.evento_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Evento borrado." };
}

/** Cada jugador marca su propia disponibilidad. */
export async function markAvailability(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = availabilitySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("marcar_disponibilidad", {
    p_inicio_en: parsed.data.inicio_en,
    p_fin_en: parsed.data.fin_en,
    p_estado: parsed.data.estado,
    p_nota: parsed.data.nota ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Disponibilidad guardada." };
}

export async function deleteAvailability(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = blockIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Los datos no son válidos." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("borrar_disponibilidad", {
    p_bloque_id: parsed.data.bloque_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Bloque borrado." };
}
