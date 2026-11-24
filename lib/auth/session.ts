import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Usuario y perfil de la petición actual; null si no hay sesión. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;

  const { data: profile, error } = await supabase
    .from("perfiles")
    .select("nombre_usuario, anonimizado_en")
    .eq("id", userId)
    .maybeSingle();
  // Un fallo de la base no es lo mismo que no tener perfil.
  if (error) throw new Error("No se pudo leer el perfil", { cause: error });

  return { userId, profile };
});

/** Exige sesión; el perfil todavía puede faltar. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/auth/login");
  // El token sigue siendo válido un rato después de anonimizar la cuenta.
  if (session.profile?.anonimizado_en) {
    redirect("/auth/error?motivo=cuenta_eliminada");
  }
  return session;
}

/** Exige sesión con perfil. */
export async function requireProfile() {
  const { userId, profile } = await requireUser();
  if (!profile) redirect("/perfil/crear");
  return { userId, username: profile.nombre_usuario };
}
