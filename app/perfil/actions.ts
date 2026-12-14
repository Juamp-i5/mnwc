"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireProfile, requireUser } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { directMessagesSchema } from "@/lib/messages/schemas";
import { type FormState } from "@/lib/form-state";
import { AVATAR_BUCKET, isAvatarPath } from "@/lib/profile/avatar";
import { parseProfileDetails } from "@/lib/profile/details";
import { parseSocialLinks } from "@/lib/profile/social";
import { minimumAgeSchema, profileErrorMessage, usernameSchema } from "@/lib/profile/username";
import { getSafeRedirectPath } from "@/lib/safe-redirect";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

export type ProfileFormState = {
  username: string;
  /** Al crear el perfil: la casilla de edad mínima sigue marcada tras un error. */
  ageConfirmed?: boolean;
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
    const age = minimumAgeSchema.safeParse(formData.get("edad_minima"));
    const ageConfirmed = age.success;
    if (!username) return { username: raw, ageConfirmed, error: invalid };
    if (!age.success) return { username: raw, error: age.error.issues[0].message };

    const supabase = await createClient();
    const { error } = await supabase.from("perfiles").insert({
      id: userId,
      nombre_usuario: username,
      edad_minima_confirmada_en: new Date().toISOString(),
    });
    // perfiles_pkey: el perfil se creó desde otra pestaña; no es un error.
    if (error && !error.message.includes("perfiles_pkey")) {
      return { username: raw, ageConfirmed, error: profileErrorMessage(error.code) };
    }
  }

  const origin = (await headers()).get("origin") ?? "http://localhost";
  revalidatePath("/", "layout");
  redirect(getSafeRedirectPath(formData.get("next"), origin, "/"));
}

// La casilla llega como "on" o no llega.
const checkboxSchema = z.literal("on").nullable();

/**
 * Editar perfil guarda todo junto: datos, redes, si se muestra el Discord,
 * quién le escribe y el nombre de usuario. Primero valida todo: si algo no es válido no guarda
 * nada. Si la base rechaza un paso, lo anterior ya quedó guardado.
 */
export async function saveProfile(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId, username: current } = await requireProfile();

  const { username, error: invalidUsername } = parseUsername(formData);
  if (!username) return { error: invalidUsername };
  const details = parseProfileDetails(formData);
  if (!details.data) return { error: details.error };
  const links = parseSocialLinks(formData);
  if (!links.data) return { error: links.error };
  // Solo viene la casilla si tiene Discord vinculado.
  const hasDiscord = formData.get("discord_vinculado") === "1";
  const discord = checkboxSchema.safeParse(formData.get("mostrar_discord"));
  if (!discord.success) return { error: "Revisa la casilla de Discord." };
  const directMessages = directMessagesSchema.safeParse(formData.get("mensajes_directos"));
  if (!directMessages.success) return { error: directMessages.error.issues[0].message };

  const supabase = await createClient();
  const error = await (async () => {
    const data = details.data;
    const { error: detailsError } = await supabase.rpc("actualizar_datos_perfil", {
      p_nacionalidad: data.nationality ?? undefined,
      p_servidor: data.server ?? undefined,
      p_idiomas: data.languages,
      p_fecha_nacimiento: data.birthDate ?? undefined,
      p_celular: data.phone ?? undefined,
      p_mostrar_nacimiento: data.showBirthDate,
    });
    if (detailsError) return databaseErrorMessage(detailsError);

    const { error: linksError } = await supabase.rpc("guardar_redes_perfil", {
      p_redes: links.data,
    });
    if (linksError) return databaseErrorMessage(linksError);

    // Si lo desvinculó desde otra pestaña no hay fila y no cambia nada.
    if (hasDiscord) {
      const { error: discordError } = await supabase
        .from("discord_perfiles")
        .update({ mostrar: discord.data === "on" })
        .eq("perfil_id", userId);
      if (discordError) return databaseErrorMessage(discordError);
    }

    const { error: messagesError } = await supabase
      .from("preferencias_mensajes")
      .upsert({
        perfil_id: userId,
        mensajes_directos: directMessages.data,
        actualizado_en: new Date().toISOString(),
      });
    if (messagesError) return databaseErrorMessage(messagesError);

    // Al final: es lo que más falla (ya ocupado) y cambia las direcciones.
    if (username !== current) {
      const { error: usernameError } = await supabase
        .from("perfiles")
        .update({ nombre_usuario: username })
        .eq("id", userId)
        .select("id")
        .single();
      // Lo demás ya quedó: que el aviso lo diga.
      if (usernameError) {
        return `Se guardó lo demás, pero no el nombre de usuario: ${profileErrorMessage(usernameError.code)}`;
      }
    }
    return null;
  })();

  // Aun con error, lo que sí se guardó debe verse.
  revalidatePath("/", "layout");
  if (error) return { error };
  return { success: "Cambios guardados." };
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
