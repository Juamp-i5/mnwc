"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSafeRedirectPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

const providerSchema = z.enum(["discord", "google"]);

export async function signInWithProvider(formData: FormData) {
  const provider = providerSchema.safeParse(formData.get("provider"));
  // Next ya comprobó que Origin coincide con Host.
  const origin = (await headers()).get("origin");
  if (!provider.success || !origin) redirect("/auth/error");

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
  if (error) redirect("/auth/error");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
