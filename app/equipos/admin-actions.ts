"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type TeamFormState } from "@/app/equipos/actions";
import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { databaseErrorMessage } from "@/lib/database-errors";
import { isLogoPath, LOGO_BUCKET } from "@/lib/teams/logo";
import { idSchema, memberRoleSchema, memberSchema } from "@/lib/teams/schemas";

// La base comprueba en cada función que quien llama sea el capitán.

const INVALID: TeamFormState = { error: "Los datos no son válidos." };

export async function changeMemberRole(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const parsed = memberRoleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { equipo_id, perfil_id, tipo, rol_juego } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cambiar_rol_jugador", {
    p_equipo_id: equipo_id,
    p_perfil_id: perfil_id,
    p_tipo: tipo,
    p_rol_juego: rol_juego,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Rol actualizado." };
}

export async function removeMember(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("retirar_jugador", {
    p_equipo_id: parsed.data.equipo_id,
    p_perfil_id: parsed.data.perfil_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function transferCaptaincy(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("transferir_capitania", {
    p_equipo_id: parsed.data.equipo_id,
    p_perfil_id: parsed.data.perfil_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function leaveTeam(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const id = idSchema.safeParse(formData.get("equipo_id"));
  if (!id.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("salir_equipo", {
    p_equipo_id: id.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect("/equipos");
}

export async function dissolveTeam(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const id = idSchema.safeParse(formData.get("equipo_id"));
  const confirmation = formData.get("confirmacion");
  if (!id.success || typeof confirmation !== "string") return INVALID;

  const supabase = await createClient();
  const { data: team } = await supabase
    .from("equipos")
    .select("nombre")
    .eq("id", id.data)
    .maybeSingle();
  if (team?.nombre !== confirmation.trim()) {
    return { error: "El nombre no coincide." };
  }

  const { error } = await supabase.rpc("disolver_equipo", {
    p_equipo_id: id.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect("/equipos");
}

/** Sin logo_ruta, quita el logo. El archivo ya lo subió el navegador. */
export async function updateLogo(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const id = idSchema.safeParse(formData.get("equipo_id"));
  if (!id.success) return INVALID;

  const path = formData.get("logo_ruta");
  const isValidPath = typeof path === "string" && isLogoPath(id.data, path);
  if (path !== null && !isValidPath) return INVALID;

  const supabase = await createClient();
  const { data: team } = await supabase
    .from("equipos")
    .select("logo_ruta")
    .eq("id", id.data)
    .maybeSingle();
  const { error } = await supabase.rpc("actualizar_logo_equipo", {
    p_equipo_id: id.data,
    p_logo_ruta: isValidPath ? path : undefined,
  });

  // Sobra el nuevo si falló y el anterior si funcionó. Si borrarlo falla, solo
  // queda un archivo suelto.
  const current = team?.logo_ruta;
  const unused = error ? path : current;
  if (typeof unused === "string" && path !== current) {
    await supabase.storage.from(LOGO_BUCKET).remove([unused]);
  }
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: isValidPath ? "Logo actualizado." : "Logo quitado." };
}
