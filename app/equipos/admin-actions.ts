"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { isLogoPath, LOGO_BUCKET } from "@/lib/teams/logo";
import { idSchema, memberRoleSchema, memberSchema } from "@/lib/teams/schemas";

// La base comprueba en cada función que quien llama sea el propietario o un
// manager, y que nadie más que el propietario toque al propietario.

const INVALID: FormState = { error: "Los datos no son válidos." };

export async function changeMemberRole(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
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
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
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

/** Solo el propietario; el nuevo conserva su rol y el anterior se queda sin cargo. */
export async function transferOwnership(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("transferir_propiedad", {
    p_equipo_id: parsed.data.equipo_id,
    p_perfil_id: parsed.data.perfil_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

/** cargo "manager" lo nombra; vacío se lo quita. */
export async function setManager(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  const position = formData.get("cargo");
  if (!parsed.success || (position !== "manager" && position !== "")) {
    return INVALID;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("asignar_cargo", {
    p_equipo_id: parsed.data.equipo_id,
    p_perfil_id: parsed.data.perfil_id,
    p_cargo: position === "manager" ? "manager" : undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: position ? "Ahora es manager." : "Ya no es manager." };
}

/** La etiqueta de capitán pasa a este jugador; con quitar="1", se le quita. */
export async function setCaptain(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;
  const remove = formData.get("quitar") === "1";

  const supabase = await createClient();
  const { error } = await supabase.rpc("nombrar_capitan", {
    p_equipo_id: parsed.data.equipo_id,
    p_perfil_id: remove ? undefined : parsed.data.perfil_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: remove ? "Sin capitán." : "Ahora es el capitán." };
}

export async function leaveTeam(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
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
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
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
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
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
