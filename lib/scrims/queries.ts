import "server-only";
import { type ServerCode } from "@/lib/riot/servers";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { type ScrimFormat, type ScrimState } from "@/lib/scrims/status";
import { rankName, type Rank } from "@/lib/tournaments/format";

const LIST_LIMIT = 50;
const ACTIVE: ScrimState[] = ["disponible", "tomada", "confirmada"];

const COLUMNS =
  "id, inicio_en, formato, servidor, estado, equipo_anfitrion_id, equipo_rival_id, anfitrion:equipos!scrims_equipo_anfitrion_id_fkey(nombre, slug), rival:equipos!scrims_equipo_rival_id_fkey(nombre, slug), rango_min:rangos!scrims_rango_min_id_fkey(liga, division), rango_max:rangos!scrims_rango_max_id_fkey(liga, division), ofrecidos:scrims_servidores(servidor)";

function fail(error: unknown): never {
  throw new Error("No se pudieron leer las scrims", { cause: error });
}

type Team = { nombre: string; slug: string };

type Row = {
  id: number;
  inicio_en: string;
  formato: string;
  servidor: string | null;
  estado: string;
  equipo_anfitrion_id: number;
  equipo_rival_id: number | null;
  anfitrion: Team;
  rival: Team | null;
  rango_min: Rank | null;
  rango_max: Rank | null;
  ofrecidos: { servidor: string }[];
};

// Los CHECK de la base garantizan estos valores.
function toScrim(row: Row) {
  return {
    id: row.id,
    startsAt: row.inicio_en,
    format: row.formato as ScrimFormat,
    /** Donde se juega; nulo mientras se busque en varios. */
    server: row.servidor,
    offeredServers: row.ofrecidos.map(({ servidor }) => servidor).toSorted(),
    state: row.estado as ScrimState,
    hostId: row.equipo_anfitrion_id,
    rivalId: row.equipo_rival_id,
    host: row.anfitrion,
    rival: row.rival,
    minRank: row.rango_min && rankName(row.rango_min),
    maxRank: row.rango_max && rankName(row.rango_max),
  };
}

export type Scrim = ReturnType<typeof toScrim>;

/** Las que se pueden aceptar, de la más próxima a la más lejana; sin servidor, de todos. */
export async function getAvailableScrims(server?: ServerCode) {
  const supabase = await createClient();
  let request = supabase
    .from("scrims")
    .select(COLUMNS)
    .eq("estado", "disponible")
    .gt("inicio_en", new Date().toISOString());
  if (server) {
    // Las que se buscan en ese servidor, aunque también en otros.
    const { data: offered, error: offeredError } = await supabase
      .from("scrims_servidores")
      .select("scrim_id")
      .eq("servidor", server);
    if (offeredError) fail(offeredError);
    request = request.in(
      "id",
      offered.map(({ scrim_id }) => scrim_id),
    );
  }
  const { data, error } = await request.order("inicio_en").limit(LIST_LIMIT);
  if (error) fail(error);
  return data.map(toScrim);
}

/** Las pendientes de los equipos que capitanea; RLS solo le muestra esas. */
export async function getTeamScrims(teamIds: number[]) {
  if (teamIds.length === 0) return [];
  const ids = teamIds.join(",");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scrims")
    .select(COLUMNS)
    .or(`equipo_anfitrion_id.in.(${ids}),equipo_rival_id.in.(${ids})`)
    .in("estado", ACTIVE)
    .order("inicio_en")
    .limit(LIST_LIMIT);
  if (error) fail(error);
  return data.map(toScrim);
}

/** Scrim visible para quien pregunta; null si no existe o no la puede ver. */
export const getScrim = cache(async (id: number) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scrims")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) fail(error);
  return data && toScrim(data);
});

/** El capitán del otro equipo; null si quien pregunta no lo puede ver. */
export async function getScrimContact(id: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("contacto_scrim", { p_scrim_id: id })
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;
  // Sin Discord vinculado, los dos vienen nulos aunque el tipo no lo diga.
  const discord: { discord_usuario: string | null; discord_id: string | null } =
    data;
  return {
    username: data.nombre_usuario,
    discordUsername: discord.discord_usuario,
    discordId: discord.discord_id,
  };
}

