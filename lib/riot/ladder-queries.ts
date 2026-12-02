import "server-only";
import { avatarUrl } from "@/lib/storage-url";
import { type ServerCode } from "@/lib/riot/servers";
import { createClient } from "@/lib/supabase/server";
import { rankName } from "@/lib/tournaments/format";

/** Cuántos jugadores muestra el ladder de un servidor. */
export const LADDER_LIMIT = 100;

/** Las cuentas clasificadas de un servidor, de mayor a menor rango. */
export async function getLadder(server: ServerCode) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ladder_soloq")
    .select(
      "cuenta_id, posicion, nombre_juego, etiqueta, liga, division, puntos_liga, victorias, derrotas, rango_actualizado_en, nombre_usuario, avatar_ruta, nacionalidad",
    )
    .eq("region", server)
    .order("posicion")
    .order("nombre_usuario")
    .limit(LADDER_LIMIT);
  if (error) throw new Error("No se pudo leer el ladder", { cause: error });

  // La vista solo trae cuentas clasificadas de perfiles activos.
  return data.map((row) => ({
    id: row.cuenta_id!,
    position: row.posicion!,
    riotId: `${row.nombre_juego}#${row.etiqueta}`,
    rank: rankName({ liga: row.liga!, division: row.division }),
    points: row.puntos_liga,
    wins: row.victorias,
    losses: row.derrotas,
    updatedAt: row.rango_actualizado_en,
    username: row.nombre_usuario!,
    avatarUrl: avatarUrl(row.avatar_ruta),
    nationality: row.nacionalidad,
  }));
}
