import "server-only";
import { cache } from "react";
import {
  isScrimNotification,
  type InvitationStatus,
  type NotificationContent,
  type NotificationType,
} from "@/lib/notifications/describe";
import { createClient } from "@/lib/supabase/server";

const LIST_LIMIT = 50;

function fail(error: unknown): never {
  throw new Error("No se pudieron leer las notificaciones", { cause: error });
}

export const countUnread = cache(async (userId: string) => {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notificaciones")
    .select("id", { count: "exact", head: true })
    .eq("perfil_id", userId)
    .is("leida_en", null);
  if (error) fail(error);
  return count ?? 0;
});

type Row = {
  tipo: string;
  riot_id: string | null;
  invitaciones_equipos: {
    estado: string;
    equipos: { nombre: string };
  } | null;
  inscripciones_jugadores: {
    retirado_en: string | null;
    inscripciones: {
      estado: string;
      equipos: { nombre: string };
      torneos: { nombre: string; slug: string };
    };
  } | null;
  // Nulo también si la RLS ya no se la muestra.
  scrims: {
    id: number;
    inicio_en: string;
    anfitrion: { nombre: string };
  } | null;
};

// Los CHECK de la base garantizan estos valores.
function toContent(row: Row): NotificationContent {
  const type = row.tipo as NotificationType;
  if (isScrimNotification(type)) {
    const scrim = row.scrims && {
      id: row.scrims.id,
      host: row.scrims.anfitrion.nombre,
      startsAt: row.scrims.inicio_en,
    };
    // Sin la scrim no hay slug: el aviso lleva a la lista.
    return {
      type,
      scrim,
      ...(scrim && { slug: String(scrim.id) }),
    };
  }
  if (type === "inscripcion_torneo") {
    const { retirado_en, inscripciones } = row.inscripciones_jugadores!;
    const status = inscripciones.estado as "confirmada" | "cancelada";
    const isReleased = status === "confirmada" && retirado_en !== null;
    return {
      type,
      team: inscripciones.equipos.nombre,
      tournament: inscripciones.torneos.nombre,
      slug: inscripciones.torneos.slug,
      registrationStatus: isReleased ? "liberado" : status,
    };
  }
  if (type !== "invitacion_equipo") return { type, riotId: row.riot_id! };

  const { estado, equipos } = row.invitaciones_equipos!;
  return {
    type,
    team: equipos.nombre,
    invitationStatus: estado as InvitationStatus,
  };
}

/** Las más recientes. */
export async function getNotifications(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notificaciones")
    .select(
      "id, tipo, riot_id, creado_en, leida_en, invitaciones_equipos(estado, equipos(nombre)), inscripciones_jugadores(retirado_en, inscripciones(estado, equipos(nombre), torneos(nombre, slug))), scrims(id, inicio_en, anfitrion:equipos!scrims_equipo_anfitrion_id_fkey(nombre))",
    )
    .eq("perfil_id", userId)
    .order("id", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(error);

  return data.map((row) => ({
    id: row.id,
    createdAt: row.creado_en,
    isUnread: row.leida_en === null,
    content: toContent(row),
  }));
}
