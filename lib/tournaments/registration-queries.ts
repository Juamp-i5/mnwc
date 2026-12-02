import "server-only";
import { avatarUrl } from "@/lib/storage-url";
import { createClient } from "@/lib/supabase/server";
import { type GameRole, type MemberType } from "@/lib/teams/schemas";
import { rankName } from "@/lib/tournaments/format";
import { type Problem } from "@/lib/tournaments/registration";

function fail(error: unknown): never {
  throw new Error("No se pudieron leer las inscripciones", { cause: error });
}

/** Equipos inscritos con sus jugadores, en el orden en que se inscribieron. */
export async function getRegistrations(tournamentId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inscripciones")
    .select(
      "id, equipos(id, nombre, slug, logo_ruta), inscripciones_jugadores(jugador_id, tipo, rol_juego, rango_actualizado_en, perfiles(nombre_usuario, avatar_ruta), rangos(liga, division))",
    )
    .eq("torneo_id", tournamentId)
    .eq("estado", "confirmada")
    .is("inscripciones_jugadores.retirado_en", null)
    .order("id")
    // Titulares antes que suplentes.
    .order("tipo", {
      referencedTable: "inscripciones_jugadores",
      ascending: false,
    })
    .order("id", { referencedTable: "inscripciones_jugadores" });
  if (error) fail(error);

  // Los CHECK de la base garantizan estos valores.
  return data.map((row) => ({
    id: row.id,
    team: row.equipos,
    players: row.inscripciones_jugadores.map((player) => ({
      userId: player.jugador_id,
      username: player.perfiles.nombre_usuario,
      avatarUrl: avatarUrl(player.perfiles.avatar_ruta),
      type: player.tipo as MemberType,
      role: player.rol_juego as GameRole,
      rank: player.rangos && rankName(player.rangos),
      rankUpdatedAt: player.rango_actualizado_en,
    })),
  }));
}

export type Registration = Awaited<ReturnType<typeof getRegistrations>>[number];

/** Quién entraría al inscribir al equipo; solo lo puede ver su capitán. */
export async function reviewRegistration(tournamentId: number, teamId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revisar_inscripcion", {
    p_torneo_id: tournamentId,
    p_equipo_id: teamId,
  });
  if (error) fail(error);

  return data
    .map((row) => ({
      userId: row.jugador_id,
      username: row.nombre_usuario,
      type: row.tipo as MemberType,
      role: row.rol_juego as GameRole,
      // Los tipos generados no dicen qué columnas de una función son opcionales.
      rankId: row.rango_id as number | null,
      rankUpdatedAt: row.rango_actualizado_en as string | null,
      problem: row.problema as Problem | null,
    }))
    .toSorted(
      (a, b) =>
        b.type.localeCompare(a.type) || a.username.localeCompare(b.username),
    );
}
