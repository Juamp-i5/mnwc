"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireProfile, requireUser } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { parseSocialLinks } from "@/lib/profile/social";
import { profileErrorMessage, usernameSchema } from "@/lib/profile/username";
import { getSafeRedirectPath } from "@/lib/safe-redirect";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ProfileFormState = {
  username: string;
  error?: string;
  saved?: boolean;
};

function parseUsername(formData: FormData) {
  const raw = formData.get("nombre_usuario");
  const result = usernameSchema.safeParse(raw);
  return {
    raw: typeof raw === "string" ? raw : "",
    username: result.data,
    error: result.error?.issues[0].message,
  };
}

export async function createProfile(
  _state: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const { userId, profile } = await requireUser();

  if (!profile) {
    const { raw, username, error: invalid } = parseUsername(formData);
    if (!username) return { username: raw, error: invalid };

    const supabase = await createClient();
    const { error } = await supabase
      .from("perfiles")
      .insert({ id: userId, nombre_usuario: username });
    // perfiles_pkey: el perfil se creó desde otra pestaña; no es un error.
    if (error && !error.message.includes("perfiles_pkey")) {
      return { username: raw, error: profileErrorMessage(error.code) };
    }
  }

  const origin = (await headers()).get("origin") ?? "http://localhost";
  revalidatePath("/", "layout");
  redirect(getSafeRedirectPath(formData.get("next"), origin, "/perfil"));
}

export async function updateUsername(
  _state: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const { userId } = await requireProfile();
  const { raw, username, error: invalid } = parseUsername(formData);
  if (!username) return { username: raw, error: invalid };

  const supabase = await createClient();
  const { error } = await supabase
    .from("perfiles")
    .update({ nombre_usuario: username })
    .eq("id", userId)
    .select("id")
    .single();
  if (error) return { username: raw, error: profileErrorMessage(error.code) };

  revalidatePath("/", "layout");
  return { username, saved: true };
}

/** Reemplaza todas las redes; la base solo toca las del usuario de la sesión. */
export async function updateSocialLinks(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { username } = await requireProfile();
  const { data: links, error: invalid } = parseSocialLinks(formData);
  if (!links) return { error: invalid };

  const supabase = await createClient();
  const { error } = await supabase.rpc("guardar_redes_perfil", {
    p_redes: links,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/perfil");
  revalidatePath(`/jugadores/${username}`);
  return { success: "Redes guardadas." };
}

/**
 * Anonimiza el perfil y da de baja al usuario en Auth (D11). La función de la
 * base impide hacerlo con equipos que capitanea o inscripciones activas.
 */
export async function deleteAccount(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId, username } = await requireProfile();
  if (formData.get("confirmacion") !== username) {
    return { error: "Escribe tu nombre de usuario exacto para confirmar." };
  }

  // Sesión verificada: la llave secreta solo llama a la función de service_role.
  const admin = createAdminClient();
  const { error } = await admin.rpc("anonimizar_perfil", { p_perfil_id: userId });
  if (error) return { error: databaseErrorMessage(error) };

  // Sin borrar la fila: perfiles apunta a auth.users sin cascada. Si falla, el
  // perfil ya está anonimizado y requireUser no deja volver a entrar.
  const { error: authError } = await admin.auth.admin.deleteUser(userId, true);
  if (authError) console.error(`Baja en Auth: ${authError.status}`);

  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/auth/error?motivo=cuenta_eliminada");
}
