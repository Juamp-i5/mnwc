"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireProfile, requireUser } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { AVATAR_BUCKET, isAvatarPath } from "@/lib/profile/avatar";
import { parseProfileDetails } from "@/lib/profile/details";
import { parseSocialLinks } from "@/lib/profile/social";
import { profileErrorMessage, usernameSchema } from "@/lib/profile/username";
import { getSafeRedirectPath } from "@/lib/safe-redirect";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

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

// La casilla llega como "on" o no llega.
const discordVisibilitySchema = z.literal("on").nullable();

/**
 * «Mostrar mi Discord en mi perfil»: aun marcada, solo lo ven usuarios con
 * sesión. La base solo deja cambiar la fila propia.
 */
export async function updateDiscordVisibility(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId, username } = await requireProfile();
  const parsed = discordVisibilitySchema.safeParse(formData.get("mostrar_discord"));
  if (!parsed.success) return { error: "Revisa la casilla de Discord." };
  const shown = parsed.data === "on";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("discord_perfiles")
    .update({ mostrar: shown })
    .eq("perfil_id", userId)
    .select("perfil_id");
  if (error) return { error: databaseErrorMessage(error) };
  // Sin fila: desvinculó Discord desde otra pestaña.
  if (data.length === 0) return { error: "Vincula tu Discord para mostrarlo." };

  revalidatePath("/perfil");
  revalidatePath(`/jugadores/${username}`);
  return { success: shown ? "Tu Discord se ve en tu perfil." : "Tu Discord ya no se ve en tu perfil." };
}

/** Nacionalidad, servidor, idiomas y los datos privados; todo opcional. */
export async function updateProfileDetails(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const { data, error: invalid } = parseProfileDetails(formData);
  if (!data) return { error: invalid };

  const supabase = await createClient();
  const { error } = await supabase.rpc("actualizar_datos_perfil", {
    p_nacionalidad: data.nationality ?? undefined,
    p_servidor: data.server ?? undefined,
    p_idiomas: data.languages,
    p_fecha_nacimiento: data.birthDate ?? undefined,
    p_celular: data.phone ?? undefined,
    p_mostrar_nacimiento: data.showBirthDate,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Datos guardados." };
}

/** Sin avatar_ruta, quita la foto. El archivo ya lo subió el navegador. */
export async function updateAvatar(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireProfile();
  const path = formData.get("avatar_ruta");
  const isValidPath = typeof path === "string" && isAvatarPath(userId, path);
  if (path !== null && !isValidPath) return { error: "La foto no es válida." };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("perfiles")
    .select("avatar_ruta")
    .eq("id", userId)
    .single();
  const { error } = await supabase.rpc("actualizar_avatar", {
    p_ruta: isValidPath ? path : undefined,
  });

  // Sobra la nueva si falló y la anterior si funcionó. Si borrarla falla, solo
  // queda un archivo suelto.
  const current = profile?.avatar_ruta;
  const unused = error ? path : current;
  if (typeof unused === "string" && path !== current) {
    await supabase.storage.from(AVATAR_BUCKET).remove([unused]);
  }
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: isValidPath ? "Foto actualizada." : "Foto quitada." };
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
  const { data: profile } = await admin
    .from("perfiles")
    .select("avatar_ruta")
    .eq("id", userId)
    .single();
  const { error } = await admin.rpc("anonimizar_perfil", { p_perfil_id: userId });
  if (error) return { error: databaseErrorMessage(error) };

  // La foto identifica a la persona: se borra el archivo. Si falla, queda
  // suelto pero ya nada lo muestra.
  if (profile?.avatar_ruta) {
    const { error: removeError } = await admin.storage
      .from(AVATAR_BUCKET)
      .remove([profile.avatar_ruta]);
    if (removeError) console.error("Borrar foto: falló");
  }

  // Sin borrar la fila: perfiles apunta a auth.users sin cascada. Si falla, el
  // perfil ya está anonimizado y requireUser no deja volver a entrar.
  const { error: authError } = await admin.auth.admin.deleteUser(userId, true);
  if (authError) console.error(`Baja en Auth: ${authError.status}`);

  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/auth/error?motivo=cuenta_eliminada");
}
