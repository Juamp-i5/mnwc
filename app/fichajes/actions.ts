"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/teams/schemas";
import { adSchema, listingSchema } from "@/lib/transfers/options";

// La base vuelve a comprobar quién llama: el propietario o un manager para el
// anuncio; el mismo jugador para su ficha.

export async function publishAd(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = adSchema.safeParse({
    equipo_id: formData.get("equipo_id"),
    roles: formData.getAll("roles"),
    servidores: formData.getAll("servidores"),
    rango_min_id: formData.get("rango_min_id"),
    rango_max_id: formData.get("rango_max_id"),
    idiomas: formData.getAll("idiomas"),
    descripcion: formData.get("descripcion"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const ad = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("publicar_anuncio_equipo", {
    p_equipo_id: ad.equipo_id,
    p_roles: ad.roles,
    p_servidores: ad.servidores,
    p_rango_min_id: ad.rango_min_id ?? undefined,
    p_rango_max_id: ad.rango_max_id ?? undefined,
    p_idiomas: ad.idiomas,
    p_descripcion: ad.descripcion,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Anuncio publicado." };
}

export async function withdrawAd(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const id = idSchema.safeParse(formData.get("equipo_id"));
  if (!id.success) return { error: "Los datos no son válidos." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("retirar_anuncio_equipo", { p_equipo_id: id.data });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function publishListing(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = listingSchema.safeParse({
    roles: formData.getAll("roles"),
    servidores: formData.getAll("servidores"),
    disponibilidad: formData.getAll("disponibilidad"),
    nota: formData.get("nota") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("publicar_ficha", {
    p_roles: parsed.data.roles,
    p_servidores: parsed.data.servidores,
    p_disponibilidad: parsed.data.disponibilidad,
    p_nota: parsed.data.nota ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Ficha publicada." };
}

export async function withdrawListing(): Promise<FormState> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc("retirar_ficha");
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}
