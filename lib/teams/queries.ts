import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { LOGO_BUCKET } from "@/lib/teams/logo";
import { type GameRole, type MemberType } from "@/lib/teams/schemas";

// Los CHECK de la base garantizan estos valores.
function toMembership(row: { tipo: string; rol_juego: string | null }) {
  return {
    type: row.tipo as MemberType,
    role: row.rol_juego as GameRole | null,
  };
}

function fail(error: unknown): never {
  throw new Error("No se pudieron leer los equipos", { cause: error });
}

/** Invitaciones que el usuario puede responder. */
export const getMyInvitations = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitaciones_equipos")
    .select("id, tipo, rol_juego, equipos(nombre, slug)")
    .eq("perfil_id", userId)
    .eq("estado", "pendiente")
    .order("creado_en");
  if (error) fail(error);

  return data.map((row) => ({
    id: row.id,
    team: row.equipos,
    ...toMembership(row),
  }));
});

export async function getMyTeams(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jugadores_equipos")
    .select("tipo, rol_juego, es_capitan, equipos(id, nombre, slug)")
    .eq("perfil_id", userId)
    .is("salida_en", null)
    .order("creado_en");
  if (error) fail(error);

  return data.map((row) => ({
    team: row.equipos,
    isCaptain: row.es_capitan,
    ...toMembership(row),
  }));
}

/** Equipo público con su roster actual; null si no existe. */
export const getTeam = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: team, error } = await supabase
    .from("equipos")
    .select("id, nombre, region, logo_ruta, disuelto_en")
    .eq("slug", slug)
    .maybeSingle();
  if (error) fail(error);
  if (!team) return null;

  const { data: members, error: membersError } = await supabase
    .from("jugadores_equipos")
    .select(
      "perfil_id, tipo, rol_juego, es_capitan, perfiles!jugadores_equipos_perfil_id_fkey(nombre_usuario)",
    )
    .eq("equipo_id", team.id)
    .is("salida_en", null)
    .order("creado_en");
  if (membersError) fail(membersError);

  return {
    id: team.id,
    name: team.nombre,
    region: team.region,
    logoUrl:
      team.logo_ruta &&
      supabase.storage.from(LOGO_BUCKET).getPublicUrl(team.logo_ruta).data
        .publicUrl,
    isDissolved: team.disuelto_en !== null,
    members: members.map((row) => ({
      userId: row.perfil_id,
      username: row.perfiles.nombre_usuario,
      isCaptain: row.es_capitan,
      ...toMembership(row),
    })),
  };
});

/** Pendientes que envió el equipo; RLS solo las muestra a su capitán. */
export async function getSentInvitations(teamId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitaciones_equipos")
    .select(
      "id, tipo, rol_juego, perfiles!invitaciones_equipos_perfil_id_fkey(nombre_usuario)",
    )
    .eq("equipo_id", teamId)
    .eq("estado", "pendiente")
    .order("creado_en");
  if (error) fail(error);

  return data.map((row) => ({
    id: row.id,
    username: row.perfiles.nombre_usuario,
    ...toMembership(row),
  }));
}
