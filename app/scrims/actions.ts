"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import {
  acceptSchema,
  cancelScrimSchema,
  publishSchema,
  respondSchema,
} from "@/lib/scrims/schemas";
import { createClient } from "@/lib/supabase/server";

// La base vuelve a comprobar que quien llama sea capitán o, al cancelar, admin.

const INVALID: FormState = { error: "Los datos no son válidos." };

export async function publishScrim(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = publishSchema.safeParse({
    ...Object.fromEntries(formData),
    servidores: formData.getAll("servidores"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { equipo_id, inicio_en, formato, rango_min_id, rango_max_id, servidores } =
    parsed.data;
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("publicar_scrim", {
    p_equipo_id: equipo_id,
    p_inicio_en: inicio_en,
    p_formato: formato,
    p_rango_min_id: rango_min_id ?? undefined,
    p_rango_max_id: rango_max_id ?? undefined,
    p_servidores: servidores,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect(`/scrims/${id}`);
}

export async function acceptScrim(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = acceptSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("aceptar_scrim", {
    p_scrim_id: parsed.data.scrim_id,
    p_equipo_id: parsed.data.equipo_id,
    p_servidor: parsed.data.servidor,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function respondScrim(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = respondSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("responder_scrim", {
    p_scrim_id: parsed.data.scrim_id,
    p_aceptar: parsed.data.aceptar,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function cancelScrim(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = cancelScrimSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_scrim", {
    p_scrim_id: parsed.data.scrim_id,
    p_motivo: parsed.data.motivo ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}
