import "server-only";
import { createClient } from "@/lib/supabase/server";
import { type TicketState, type TicketType } from "@/lib/support/options";

function fail(error: unknown): never {
  throw new Error("No se pudo leer el soporte", { cause: error });
}

const LIST_LIMIT = 100;

/**
 * Los tickets que la RLS deja ver: los propios o, para un admin, todos. Los
 * más recientes arriba.
 */
export async function getTickets(state?: TicketState) {
  const supabase = await createClient();
  let request = supabase
    .from("tickets_soporte")
    .select(
      "id, tipo, asunto, estado, creado_en, actualizado_en, autor:perfiles!tickets_soporte_perfil_id_fkey(nombre_usuario)",
    );
  if (state) request = request.eq("estado", state);
  const { data, error } = await request
    .order("actualizado_en", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(error);
  // Los CHECK de la base garantizan estos valores.
  return data.map((row) => ({
    id: row.id,
    type: row.tipo as TicketType,
    subject: row.asunto,
    state: row.estado as TicketState,
    createdAt: row.creado_en,
    updatedAt: row.actualizado_en,
    author: row.autor.nombre_usuario,
  }));
}

/** El ticket con su conversación; null si no existe o no se puede ver. */
export async function getTicket(id: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tickets_soporte")
    .select(
      "id, perfil_id, tipo, asunto, estado, creado_en, reporta_hasta_mensaje_id, autor:perfiles!tickets_soporte_perfil_id_fkey(nombre_usuario), jugador:perfiles!tickets_soporte_jugador_reportado_id_fkey(nombre_usuario), equipo:equipos!tickets_soporte_equipo_reportado_id_fkey(nombre, slug), mensajes_ticket(id, de_admin, texto, creado_en, autor:perfiles!mensajes_ticket_autor_id_fkey(nombre_usuario))",
    )
    .eq("id", id)
    .order("id", { referencedTable: "mensajes_ticket" })
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;
  return {
    id: data.id,
    ownerId: data.perfil_id,
    type: data.tipo as TicketType,
    subject: data.asunto,
    state: data.estado as TicketState,
    createdAt: data.creado_en,
    author: data.autor.nombre_usuario,
    reportedPlayer: data.jugador?.nombre_usuario ?? null,
    reportedTeam: data.equipo,
    /** Si es el reporte de una conversación de Mensajes. */
    reportsConversation: data.reporta_hasta_mensaje_id !== null,
    messages: data.mensajes_ticket.map((message) => ({
      id: message.id,
      fromAdmin: message.de_admin,
      text: message.texto,
      createdAt: message.creado_en,
      author: message.autor.nombre_usuario,
    })),
  };
}

/** Igual que el límite de privado.conversacion_reportada. */
export const REPORTED_MESSAGES_LIMIT = 200;

/** La conversación adjunta a un reporte, hasta el reporte. La base solo se la da a un admin. */
export async function getReportedConversation(ticketId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("conversacion_reportada", { p_ticket_id: ticketId });
  if (error) fail(error);
  return data.map((message, index) => ({
    key: index,
    author: message.autor,
    text: message.texto,
    createdAt: message.creado_en,
  }));
}
