"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin, requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { insertWithSlug } from "@/lib/slug";
import { createClient } from "@/lib/supabase/server";
import {
  cancelSchema,
  tournamentIdSchema,
  tournamentSchema,
} from "@/lib/tournaments/schemas";

// La base vuelve a comprobar que quien llama sea admin.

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
