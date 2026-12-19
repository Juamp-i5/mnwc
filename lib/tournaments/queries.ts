import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { rankName, type PrizePool, type Rank } from "@/lib/tournaments/format";
import { type Format, type Schedule } from "@/lib/tournaments/options";
import { type TournamentState } from "@/lib/tournaments/status";

const LIST_LIMIT = 50;

const COLUMNS =
  "id, nombre, slug, descripcion, formato, region, rango_min_id, rango_max_id, tipo_horario, inscripcion_abre_en, inscripcion_cierra_en, inicio_en, fin_en, portada_ruta, cupo_equipos, minimo_equipos, cuota_centavos, tipo_bolsa, bolsa_fija_centavos, bolsa_variable_pb, equipos_por_grupo, clasifican_por_grupo, estado, publicado_en, rango_min:rangos!torneos_rango_min_id_fkey(liga, division), rango_max:rangos!torneos_rango_max_id_fkey(liga, division), inscripciones(count)";

function fail(error: unknown): never {
  throw new Error("No se pudieron leer los torneos", { cause: error });
}

type Row = {
  id: number;
  nombre: string;
  slug: string;
  descripcion: string | null;
  formato: string;
  region: string;
  rango_min_id: number | null;
  rango_max_id: number | null;
  tipo_horario: string;
  inscripcion_abre_en: string;
  inscripcion_cierra_en: string;
  inicio_en: string;
  fin_en: string | null;
  portada_ruta: string | null;
  cupo_equipos: number;
  minimo_equipos: number;
  cuota_centavos: number;
  tipo_bolsa: string;
  bolsa_fija_centavos: number | null;
  bolsa_variable_pb: number | null;
  equipos_por_grupo: number | null;
  clasifican_por_grupo: number | null;
  estado: string;
  publicado_en: string | null;
  rango_min: Rank | null;
  rango_max: Rank | null;
  inscripciones: { count: number }[];
};

// Los CHECK de la base garantizan estos valores.
function toTournament(row: Row) {
  const pool: PrizePool =
    row.tipo_bolsa === "variable"
      ? { type: "variable", share: row.bolsa_variable_pb! }
      : { type: "fija", amount: row.bolsa_fija_centavos! };

  return {
    id: row.id,
    name: row.nombre,
    slug: row.slug,
    description: row.descripcion,
    format: row.formato as Format,
    region: row.region,
    minRankId: row.rango_min_id,
    maxRankId: row.rango_max_id,
    minRank: row.rango_min && rankName(row.rango_min),
    maxRank: row.rango_max && rankName(row.rango_max),
    schedule: row.tipo_horario as Schedule,
    opensAt: row.inscripcion_abre_en,
    closesAt: row.inscripcion_cierra_en,
    startsAt: row.inicio_en,
    /** Cuándo termina; opcional e informativo. */
    endsAt: row.fin_en,
    /** Ruta de la portada en Storage; coverUrl la vuelve URL. */
    coverPath: row.portada_ruta,
    registered: row.inscripciones[0].count,
    capacity: row.cupo_equipos,
    minimum: row.minimo_equipos,
    entryFee: row.cuota_centavos,
    pool,
    groupSize: row.equipos_por_grupo,
    groupQualifiers: row.clasifican_por_grupo,
    state: row.estado as TournamentState,
    isPublished: row.publicado_en !== null,
  };
}

export type Tournament = ReturnType<typeof toTournament>;

export type TournamentFilters = { view: "activos" | "terminados"; format?: Format };

/** Torneos publicados. */
export async function getTournaments({ view, format }: TournamentFilters) {
  const isActive = view === "activos";
  const supabase = await createClient();
  let query = supabase
    .from("torneos")
    .select(COLUMNS)
    .not("publicado_en", "is", null)
    .eq("inscripciones.estado", "confirmada")
    .in(
      "estado",
      isActive ? ["publicado", "en_curso"] : ["finalizado", "cancelado"],
    )
    .order("inicio_en", { ascending: isActive })
    .limit(LIST_LIMIT);
  if (format) query = query.eq("formato", format);

  const { data, error } = await query;
  if (error) fail(error);
  return data.map(toTournament);
}

/** RLS solo los muestra a un admin. */
export async function getDrafts() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("torneos")
    .select(COLUMNS)
    .eq("estado", "borrador")
    .eq("inscripciones.estado", "confirmada")
    .order("creado_en", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(error);
  return data.map(toTournament);
}

/** Torneo visible para quien pregunta; null si no existe. */
export const getTournament = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("torneos")
    .select(`${COLUMNS}, premios_torneo(lugar, porcentaje_pb)`)
    .eq("slug", slug)
    .eq("inscripciones.estado", "confirmada")
    .order("lugar", { referencedTable: "premios_torneo" })
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;

  return {
    ...toTournament(data),
    prizes: data.premios_torneo.map(({ lugar, porcentaje_pb }) => ({
      place: lugar,
      share: porcentaje_pb,
    })),
  };
});

export async function getRanks() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rangos")
    .select("id, liga, division")
    .order("id");
  if (error) fail(error);
  return data.map((rank) => ({ id: rank.id, league: rank.liga, name: rankName(rank) }));
}
