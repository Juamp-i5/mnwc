"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { emailLoginMessage } from "@/lib/auth/email";
import { logAuthFailure } from "@/lib/auth/log";
import { type FormState } from "@/lib/form-state";
import { getSafeRedirectPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

const providerSchema = z.enum(["discord", "google"]);

export async function signInWithProvider(formData: FormData) {
  const provider = providerSchema.safeParse(formData.get("provider"));
  // Next ya comprobó que Origin coincide con Host.
  const origin = (await headers()).get("origin");
  if (!provider.success || !origin) {
    logAuthFailure("inicio", { message: "Proveedor u origen no válido" });
    redirect("/auth/error");
  }

  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set(
    "next",
    getSafeRedirectPath(formData.get("next"), origin, "/perfil"),
  );

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: provider.data,
    options: { redirectTo: callback.toString() },
  });
  if (error) {
    logAuthFailure("inicio", error);
    redirect("/auth/error");
  }
  redirect(data.url);
}

const emailSchema = z.email({ error: "Escribe un correo válido." });

/**
 * Manda un enlace para entrar al correo de una cuenta que ya existe: el de
 * Google o Discord. Las cuentas nuevas se crean con esos proveedores.
 */
export async function signInWithEmail(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = emailSchema.safeParse(String(formData.get("correo") ?? "").trim());
  if (!email.success) return { error: email.error.issues[0].message };
  // Next ya comprobó que Origin coincide con Host.
  const origin = (await headers()).get("origin");
  if (!origin) return { error: "No se pudo enviar el enlace. Inténtalo de nuevo." };

  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set(
    "next",
    getSafeRedirectPath(formData.get("next"), origin, "/perfil"),
  );

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: false, emailRedirectTo: callback.toString() },
  });
  // Un correo sin cuenta también da error; no se avisa para no revelarlo.
  if (error && error.status !== 422 && error.status !== 400) logAuthFailure("correo", error);
  return emailLoginMessage(error);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

/**
 * Vincula Discord a la cuenta de quien entró con otro proveedor. Discord pide
 * permiso y regresa a Editar perfil con el usuario ya vinculado.
 */
export async function linkDiscord() {
  const origin = (await headers()).get("origin");
  if (!origin) redirect("/auth/error");
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", "/perfil");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.linkIdentity({
    provider: "discord",
    options: { redirectTo: callback.toString() },
  });
  if (error) {
    logAuthFailure("vincular", error);
    redirect("/auth/error");
  }
  redirect(data.url);
}

/** Quita Discord; solo si la cuenta tiene otra forma de entrar. */
export async function unlinkDiscord() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUserIdentities();
  const identities = data?.identities ?? [];
  const discord = identities.find(({ provider }) => provider === "discord");
  if (discord && identities.length > 1) {
    const { error } = await supabase.auth.unlinkIdentity(discord);
    if (error) logAuthFailure("desvincular", error);
  }
  redirect("/perfil");
}
