"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { databaseErrorMessage } from "@/lib/database-errors";
import { idSchema, invitationSchema, teamSchema } from "@/lib/teams/schemas";
import { slugify } from "@/lib/teams/slug";

export type TeamFormState = { error?: string; success?: string };

const MAX_SLUG_ATTEMPTS = 3;

export async function createTeam(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const parsed = teamSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { nombre, tipo, rol_juego } = parsed.data;
  const supabase = await createClient();
  let slug = slugify(nombre);
  for (let attempt = 1; ; attempt++) {
    const { error } = await supabase.rpc("crear_equipo", {
      p_nombre: nombre,
      p_slug: slug,
      p_tipo: tipo,
      p_rol_juego: rol_juego,
    });
    if (!error) break;
    // Dos nombres distintos pueden dar el mismo slug.
    if (
      !error.message.includes("equipos_slug_uk") ||
      attempt === MAX_SLUG_ATTEMPTS
    ) {
      return { error: databaseErrorMessage(error) };
    }
    slug = slugify(nombre, crypto.randomUUID().slice(0, 4));
  }

  revalidatePath("/", "layout");
  redirect(`/equipos/${slug}`);
}

export async function invitePlayer(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const parsed = invitationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { equipo_id, nombre_usuario, tipo, rol_juego } = parsed.data;
  const supabase = await createClient();
  const { data: player } = await supabase
    .from("perfiles")
    .select("id, nombre_usuario")
    // El esquema solo deja pasar un comodín de LIKE: el guion bajo.
    .ilike("nombre_usuario", nombre_usuario.replaceAll("_", "\\_"))
    .is("anonimizado_en", null)
    .maybeSingle();
  if (!player) return { error: "No existe un jugador con ese nombre." };

  const { error } = await supabase.rpc("invitar_jugador", {
    p_equipo_id: equipo_id,
    p_perfil_id: player.id,
    p_tipo: tipo,
    p_rol_juego: rol_juego,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: `Invitaste a ${player.nombre_usuario}.` };
}

const answerSchema = z.object({
  invitacion_id: idSchema,
  respuesta: z.enum(["aceptar", "rechazar"]),
});

export async function answerInvitation(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const parsed = answerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "La invitación no es válida." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("responder_invitacion", {
    p_invitacion_id: parsed.data.invitacion_id,
    p_aceptar: parsed.data.respuesta === "aceptar",
  });
  // También si falla: la invitación pudo cambiar mientras tanto.
  revalidatePath("/", "layout");
  return error ? { error: databaseErrorMessage(error) } : {};
}

export async function cancelInvitation(
  _state: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  await requireProfile();
  const id = idSchema.safeParse(formData.get("invitacion_id"));
  if (!id.success) return { error: "La invitación no es válida." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_invitacion", {
    p_invitacion_id: id.data,
  });
  revalidatePath("/", "layout");
  return error ? { error: databaseErrorMessage(error) } : {};
}
