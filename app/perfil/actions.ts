"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireProfile, requireUser } from "@/lib/auth/session";
import { profileErrorMessage, usernameSchema } from "@/lib/profile/username";
import { getSafeRedirectPath } from "@/lib/safe-redirect";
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
