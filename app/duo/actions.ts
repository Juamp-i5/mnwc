"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { applicationSchema, duoAdSchema } from "@/lib/duo/options";
import { type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/teams/schemas";

// La base vuelve a comprobar quién llama: la cuenta debe ser suya, solo quien
// publicó responde y solo quien se postuló retira su postulación.

export async function publishDuoAd(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = duoAdSchema.safeParse({
    cuenta_riot_id: formData.get("cuenta_riot_id"),
    rol: formData.get("rol"),
    roles_buscados: formData.getAll("roles_buscados"),
    microfono: formData.get("microfono"),
    nota: formData.get("nota") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const ad = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("publicar_anuncio_duo", {
    p_cuenta_riot_id: ad.cuenta_riot_id,
    p_rol: ad.rol,
    p_roles_buscados: ad.roles_buscados,
    p_microfono: ad.microfono,
    p_nota: ad.nota ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/duo");
  return { success: "Anuncio publicado. Vence en 7 días." };
}

const idOf = (formData: FormData, field: string) =>
  idSchema.safeParse(formData.get(field));

export async function withdrawDuoAd(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const id = idOf(formData, "anuncio_id");
  if (!id.success) return { error: "Los datos no son válidos." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("retirar_anuncio_duo", {
    p_anuncio_id: id.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/duo");
  return {};
}

export async function applyToDuo(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = applicationSchema.safeParse({
    anuncio_id: formData.get("anuncio_id"),
    nota: formData.get("nota") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("postular_duo", {
    p_anuncio_id: parsed.data.anuncio_id,
    p_nota: parsed.data.nota ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/duo");
  return { success: "Postulación enviada." };
}

export async function withdrawApplication(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const id = idOf(formData, "postulacion_id");
  if (!id.success) return { error: "Los datos no son válidos." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("retirar_postulacion_duo", {
    p_postulacion_id: id.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/duo");
  return {};
}

const answerSchema = z.object({
  postulacion_id: idSchema,
  respuesta: z.enum(["aceptar", "rechazar"]),
});

export async function answerApplication(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = answerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Los datos no son válidos." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("responder_postulacion_duo", {
    p_postulacion_id: parsed.data.postulacion_id,
    p_aceptar: parsed.data.respuesta === "aceptar",
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/duo");
  return {};
}
