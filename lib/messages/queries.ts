import "server-only";
import { cache } from "react";
import { avatarUrl, logoUrl } from "@/lib/storage-url";
import { createClient } from "@/lib/supabase/server";

function fail(error: unknown): never {
  throw new Error("No se pudieron leer los mensajes", { cause: error });
}

const MESSAGE_LIMIT = 200;

const HEADER =
  "id, tipo, ultimo_mensaje_en, creado_en, perfil_a:perfiles!conversaciones_perfil_a_id_fkey(id, nombre_usuario, avatar_ruta), perfil_b:perfiles!conversaciones_perfil_b_id_fkey(id, nombre_usuario, avatar_ruta), equipos(nombre, slug, logo_ruta), scrims(id, inicio_en, anfitrion:equipos!scrims_equipo_anfitrion_id_fkey(nombre, logo_ruta), rival:equipos!scrims_equipo_rival_id_fkey(nombre, logo_ruta))";

type Person = { id: string; nombre_usuario: string; avatar_ruta: string | null } | null;
type Team = { nombre: string; logo_ruta: string | null } | null;
type HeaderRow = {
  id: number;
  tipo: string;
  ultimo_mensaje_en: string | null;
  creado_en: string;
  perfil_a: Person;
  perfil_b: Person;
  equipos: { nombre: string; slug: string; logo_ruta: string | null } | null;
  scrims: { id: number; inicio_en: string; anfitrion: Team; rival: Team } | null;
};

export type ConversationKind = "directa" | "equipo" | "scrim";

/** Con quién o de qué es la conversación, visto por el usuario. */
function toHeader(row: HeaderRow, userId: string) {
  const kind = row.tipo as ConversationKind;
  if (kind === "directa") {
    const other = row.perfil_a?.id === userId ? row.perfil_b : row.perfil_a;
    return {
      id: row.id,
      kind,
      title: other?.nombre_usuario ?? "Jugador",
      subtitle: "Mensaje directo",
      image: { type: "avatar" as const, url: avatarUrl(other?.avatar_ruta) },
      otherUsername: other?.nombre_usuario ?? null,
      href: other ? `/jugadores/${other.nombre_usuario}` : null,
      lastAt: row.ultimo_mensaje_en ?? row.creado_en,
    };
  }
  if (kind === "equipo") {
    return {
      id: row.id,
      kind,
      title: row.equipos?.nombre ?? "Equipo",
      subtitle: "Chat del equipo",
      image: { type: "team" as const, url: logoUrl(row.equipos?.logo_ruta) },
      otherUsername: null,
      href: row.equipos ? `/equipos/${row.equipos.slug}` : null,
      lastAt: row.ultimo_mensaje_en ?? row.creado_en,
    };
  }
  const host = row.scrims?.anfitrion;
  const rival = row.scrims?.rival;
  return {
    id: row.id,
    kind,
    title: `${host?.nombre ?? "Anfitrión"} vs ${rival?.nombre ?? "rival"}`,
    subtitle: "Chat de la scrim",
    image: { type: "team" as const, url: logoUrl(host?.logo_ruta) },
    otherUsername: null,
    href: row.scrims ? `/scrims/${row.scrims.id}` : null,
    lastAt: row.ultimo_mensaje_en ?? row.creado_en,
  };
}

export type ConversationHeader = ReturnType<typeof toHeader>;

/** Las conversaciones del usuario, la más reciente arriba, con su último mensaje. */
// cache: la bandeja y su marco la piden en el mismo render.
export const getConversations = cache(async (userId: string) => {
  const supabase = await createClient();
  const [conversations, reads] = await Promise.all([
    supabase
      .from("conversaciones")
      .select(`${HEADER}, mensajes(id, texto, autor_id)`)
      .order("ultimo_mensaje_en", { ascending: false, nullsFirst: false })
      .order("id", { referencedTable: "mensajes", ascending: false })
      .limit(1, { referencedTable: "mensajes" }),
    supabase.from("lecturas_conversacion").select("conversacion_id, leido_hasta_id"),
  ]);
  if (conversations.error) fail(conversations.error);
  if (reads.error) fail(reads.error);

  const readUpTo = new Map(reads.data.map((row) => [row.conversacion_id, row.leido_hasta_id]));
  return (conversations.data as unknown as (HeaderRow & {
    mensajes: { id: number; texto: string; autor_id: string }[];
  })[]).map((row) => {
    const last = row.mensajes[0] ?? null;
    return {
      ...toHeader(row, userId),
      lastMessage: last?.texto ?? null,
      isUnread:
        last !== null && last.autor_id !== userId && last.id > (readUpTo.get(row.id) ?? 0),
    };
  });
});

/** La conversación con sus mensajes más recientes; null si no se puede ver. */
export async function getConversation(id: number, userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversaciones")
    .select(
      `${HEADER}, mensajes(id, texto, creado_en, autor_id, autor:perfiles!mensajes_autor_id_fkey(nombre_usuario, avatar_ruta))`,
    )
    .eq("id", id)
    .order("id", { referencedTable: "mensajes", ascending: false })
    .limit(MESSAGE_LIMIT, { referencedTable: "mensajes" })
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;

  const row = data as unknown as HeaderRow & {
    mensajes: {
      id: number;
      texto: string;
      creado_en: string;
      autor_id: string;
      autor: { nombre_usuario: string; avatar_ruta: string | null };
    }[];
  };
  const header = toHeader(row, userId);
  let blocked = false;
  if (header.kind === "directa") {
    const other = row.perfil_a?.id === userId ? row.perfil_b : row.perfil_a;
    // La RLS solo muestra los bloqueos propios.
    const { data: blocks, error: blocksError } = await supabase
      .from("bloqueos")
      .select("bloqueado_id")
      .eq("bloqueado_id", other?.id ?? "");
    if (blocksError) fail(blocksError);
    blocked = blocks.length > 0;
  }
  return {
    ...header,
    blockedByMe: blocked,
    messages: row.mensajes.toReversed().map((message) => ({
      id: message.id,
      text: message.texto,
      createdAt: message.creado_en,
      isMine: message.autor_id === userId,
      author: message.autor.nombre_usuario,
      avatarUrl: avatarUrl(message.autor.avatar_ruta),
    })),
  };
}

/** Conversaciones con mensajes sin leer, para el encabezado. */
export async function countUnreadConversations() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("contar_conversaciones_sin_leer");
  if (error) fail(error);
  return data;
}
