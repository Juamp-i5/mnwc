"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin, requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { insertWithSlug } from "@/lib/slug";
import { COVER_BUCKET, isCoverPath } from "@/lib/tournaments/cover";
import { createClient } from "@/lib/supabase/server";
import {
  cancelRegistrationSchema,
  cancelSchema,
  registrationSchema,
  releaseSchema,
  tournamentIdSchema,
  tournamentSchema,
} from "@/lib/tournaments/schemas";

// La base vuelve a comprobar que quien llama sea admin o, al inscribir, capitán.

const INVALID: FormState = { error: "Los datos no son válidos." };
const FORBIDDEN: FormState = { error: "No tienes permiso para hacer esto." };

async function canManage() {
  await requireProfile();
  return isAdmin();
}

export async function createTournament(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = tournamentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { slug, error } = await insertWithSlug(
    parsed.data.nombre,
    { fallback: "torneo", constraint: "torneos_slug_uk" },
    (candidate) =>
      supabase.rpc("crear_torneo", {
        p_slug: candidate,
        p_datos: parsed.data,
      }),
  );
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect(`/torneos/${slug}`);
}

export async function updateTournament(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const fields = Object.fromEntries(formData);
  const id = tournamentIdSchema.safeParse(fields);
  if (!id.success) return INVALID;
  const parsed = tournamentSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("editar_torneo", {
    p_torneo_id: id.data.torneo_id,
    p_datos: parsed.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  const { data: tournament } = await supabase
    .from("torneos")
    .select("slug")
    .eq("id", id.data.torneo_id)
    .maybeSingle();
  revalidatePath("/", "layout");
  redirect(tournament ? `/torneos/${tournament.slug}` : "/torneos");
}

export async function publishTournament(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = tournamentIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("publicar_torneo", {
    p_torneo_id: parsed.data.torneo_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function cancelTournament(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = cancelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_torneo", {
    p_torneo_id: parsed.data.torneo_id,
    p_motivo: parsed.data.motivo,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function registerTeam(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = registrationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const { torneo_id, equipo_id, slug } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("inscribir_equipo", {
    p_torneo_id: torneo_id,
    p_equipo_id: equipo_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect(`/torneos/${slug}`);
}

export async function releasePlayer(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = releaseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("liberar_jugador", {
    p_inscripcion_id: parsed.data.inscripcion_id,
    p_jugador_id: parsed.data.jugador_id,
    p_motivo: parsed.data.motivo,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function cancelRegistration(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = cancelRegistrationSchema.safeParse(
    Object.fromEntries(formData),
  );
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_inscripcion", {
    p_inscripcion_id: parsed.data.inscripcion_id,
    p_motivo: parsed.data.motivo,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

/** Sin portada_ruta, quita la portada. El archivo ya lo subió el navegador. */
export async function updateCover(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const id = tournamentIdSchema.safeParse(Object.fromEntries(formData));
  if (!id.success) return INVALID;
  const tournamentId = id.data.torneo_id;

  const path = formData.get("portada_ruta");
  const isValidPath = typeof path === "string" && isCoverPath(tournamentId, path);
  if (path !== null && !isValidPath) return INVALID;

  const supabase = await createClient();
  const { data: tournament } = await supabase
    .from("torneos")
    .select("portada_ruta")
    .eq("id", tournamentId)
    .maybeSingle();
  const { error } = await supabase.rpc("actualizar_portada_torneo", {
    p_torneo_id: tournamentId,
    p_ruta: isValidPath ? path : undefined,
  });

  // Sobra la nueva si falló y la anterior si funcionó.
  const current = tournament?.portada_ruta;
  const unused = error ? path : current;
  if (typeof unused === "string" && path !== current) {
    await supabase.storage.from(COVER_BUCKET).remove([unused]);
  }
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: isValidPath ? "Portada actualizada." : "Portada quitada." };
}
