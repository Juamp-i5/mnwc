import "server-only";
import { cache } from "react";
import {
  isMatchNotification,
  isDuoNotification,
  isTicketNotification,
  isTransferNotification,
  isScrimNotification,
  type InvitationStatus,
  type NotificationContent,
  type NotificationType,
} from "@/lib/notifications/describe";
import { createClient } from "@/lib/supabase/server";
import { type TransferRole } from "@/lib/transfers/options";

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
  partidos: {
    id: number;
    etapas: { torneos: { nombre: string; slug: string } };
    a: { inscripciones: { equipos: { nombre: string } } } | null;
    b: { inscripciones: { equipos: { nombre: string } } } | null;
  } | null;
  pagos_premios: {
    monto_centavos: number;
    premios_torneo: { torneos: { nombre: string; slug: string } };
  } | null;
  tickets_soporte: { id: number; asunto: string } | null;
  postulaciones_equipos: {
    rol: string;
    perfiles: { nombre_usuario: string };
    equipos: { nombre: string; slug: string };
  } | null;
  postulaciones_duo: {
    perfiles: { nombre_usuario: string };
    anuncios_duo: { perfiles: { nombre_usuario: string } };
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
  if (isTicketNotification(type)) {
    const ticket = row.tickets_soporte;
    return {
      type,
      subject: ticket?.asunto ?? null,
      ...(ticket && { ref: String(ticket.id) }),
    };
  }
  if (isTransferNotification(type)) {
    const application = row.postulaciones_equipos;
    if (!application) return { type, application: null };
    // A los managers los lleva a Editar equipo; al jugador aceptado, al equipo.
    const ref =
      type === "fichaje_postulacion"
        ? `${application.equipos.slug}/editar`
        : type === "fichaje_aceptada"
          ? application.equipos.slug
          : undefined;
    return {
      type,
      application: {
        player: application.perfiles.nombre_usuario,
        team: application.equipos.nombre,
        role: application.rol as TransferRole,
      },
      ...(ref && { ref }),
    };
  }
  if (isDuoNotification(type)) {
    const application = row.postulaciones_duo;
    // A quien publicó le dice quién se postuló; al postulante, quién publicó.
    const player =
      application &&
      (type === "duo_postulacion"
        ? application.perfiles.nombre_usuario
        : application.anuncios_duo.perfiles.nombre_usuario);
    return { type, player };
  }
  if (type === "premio_pagado") {
    const prize = row.pagos_premios;
    return {
      type,
      prize: prize && {
        tournament: prize.premios_torneo.torneos.nombre,
        amount: prize.monto_centavos,
      },
      ...(prize && { ref: prize.premios_torneo.torneos.slug }),
    };
  }
  if (isMatchNotification(type)) {
    const match = row.partidos;
    return {
      type,
      match: match && {
        tournament: match.etapas.torneos.nombre,
        teams: [
          match.a?.inscripciones.equipos.nombre ?? null,
          match.b?.inscripciones.equipos.nombre ?? null,
        ],
      },
      ...(match && { ref: `${match.etapas.torneos.slug}/partidos/${match.id}` }),
    };
  }
  if (isScrimNotification(type)) {
    const scrim = row.scrims && {
      id: row.scrims.id,
      host: row.scrims.anfitrion.nombre,
      startsAt: row.scrims.inicio_en,
    };
    // Sin la scrim no hay ref: el aviso lleva a la lista.
    return {
      type,
      scrim,
      ...(scrim && { ref: String(scrim.id) }),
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
      ref: inscripciones.torneos.slug,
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
      "id, tipo, riot_id, creado_en, leida_en, invitaciones_equipos(estado, equipos(nombre)), inscripciones_jugadores(retirado_en, inscripciones(estado, equipos(nombre), torneos(nombre, slug))), scrims(id, inicio_en, anfitrion:equipos!scrims_equipo_anfitrion_id_fkey(nombre)), partidos(id, etapas(torneos(nombre, slug)), a:participantes_etapa!partidos_participante_a_fk(inscripciones(equipos(nombre))), b:participantes_etapa!partidos_participante_b_fk(inscripciones(equipos(nombre)))), pagos_premios(monto_centavos, premios_torneo!pagos_premios_premio_fk(torneos(nombre, slug))), postulaciones_duo(perfiles(nombre_usuario), anuncios_duo(perfiles(nombre_usuario))), tickets_soporte(id, asunto), postulaciones_equipos(rol, perfiles!postulaciones_equipos_perfil_id_fkey(nombre_usuario), equipos(nombre, slug))",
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
