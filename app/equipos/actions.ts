"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { insertWithSlug } from "@/lib/slug";
import { createClient } from "@/lib/supabase/server";
import { parseTeamDetails } from "@/lib/teams/details";
import {
  idSchema,
  invitationSchema,
  inviteCodeSchema,
  inviteLinkExpirySchema,
  renameTeamSchema,
  teamSchema,
} from "@/lib/teams/schemas";

export async function createTeam(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = teamSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { nombre, tipo, rol_juego } = parsed.data;
  const supabase = await createClient();
  const { slug, error } = await insertWithSlug(
    nombre,
    { fallback: "equipo", constraint: "equipos_slug_uk" },
    (candidate) =>
      supabase.rpc("crear_equipo", {
        p_nombre: nombre,
        p_slug: candidate,
        p_tipo: tipo,
        p_rol_juego: rol_juego,
      }),
  );
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect(`/equipos/${slug}`);
}

export async function invitePlayer(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = invitationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { equipo_id, nombre_usuario, tipo, rol_juego, nota, contrato_hasta, contrato_torneos } =
    parsed.data;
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
    p_nota: nota ?? undefined,
    p_contrato_hasta: contrato_hasta ?? undefined,
    p_contrato_torneos: contrato_torneos ?? undefined,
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
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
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
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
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

/** Tag, enfoque y redes; la base comprueba que sea el capitán. */
/**
 * Editar equipo guarda junto los datos (tag, enfoque, redes, servidores) y el
 * nombre. Primero valida todo; el nombre va al final porque es lo que más
 * falla (ya existe). La base comprueba que quien guarda administre el equipo.
 */
export async function saveTeam(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const { data, error: invalid } = parseTeamDetails(formData);
  if (!data) return { error: invalid };
  const rename = renameTeamSchema.safeParse({
    equipo_id: formData.get("equipo_id"),
    nombre: formData.get("nombre"),
  });
  if (!rename.success) return { error: rename.error.issues[0].message };
  // Solo para no llamar de más: si no coincide, se intenta cambiar.
  const renamed = rename.data.nombre !== formData.get("nombre_actual");

  const supabase = await createClient();
  const error = await (async () => {
    const { error: detailsError } = await supabase.rpc("actualizar_datos_equipo", {
      p_equipo_id: data.teamId,
      p_tag: data.tag,
      p_enfoque: data.focus,
      p_redes: data.links,
      p_servidores: data.servers,
    });
    if (detailsError) return databaseErrorMessage(detailsError);
    if (renamed) {
      const { error: renameError } = await supabase.rpc("cambiar_nombre_equipo", {
        p_equipo_id: rename.data.equipo_id,
        p_nombre: rename.data.nombre,
      });
      // Los datos ya quedaron: que el aviso lo diga.
      if (renameError) {
        return `Se guardaron los datos, pero no el nombre: ${databaseErrorMessage(renameError)}`;
      }
    }
    return null;
  })();

  // Aun con error, lo que sí se guardó debe verse.
  revalidatePath("/", "layout");
  if (error) return { error };
  return { success: "Cambios guardados." };
}

/** Crea el enlace del equipo con su caducidad; si había uno, deja de servir. */
export async function createInviteLink(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const teamId = idSchema.safeParse(formData.get("equipo_id"));
  if (!teamId.success) return { error: "El equipo no es válido." };

  const days = inviteLinkExpirySchema.safeParse(formData.get("caducidad"));
  if (!days.success) return { error: days.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("crear_enlace_invitacion", {
    p_equipo_id: teamId.data,
    // null es sin caducidad; los tipos generados no lo saben porque tiene default.
    p_dias: days.data as number,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Enlace listo para compartir." };
}

export async function disableInviteLink(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const teamId = idSchema.safeParse(formData.get("equipo_id"));
  if (!teamId.success) return { error: "El equipo no es válido." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("desactivar_enlace_invitacion", {
    p_equipo_id: teamId.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "El enlace ya no sirve." };
}

/** Entra al equipo sin asignar y lleva a su página. */
export async function joinWithLink(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const code = inviteCodeSchema.safeParse(formData.get("codigo"));
  if (!code.success) return { error: "Este enlace ya no sirve." };

  const supabase = await createClient();
  const { data: slug, error } = await supabase.rpc("unirse_con_enlace", {
    p_codigo: code.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect(`/equipos/${slug}`);
}

/** Cambia el nombre; la dirección del equipo sigue igual. */
