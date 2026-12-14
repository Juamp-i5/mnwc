import "server-only";
import { logoUrl } from "@/lib/storage-url";
import { createClient } from "@/lib/supabase/server";
import { type RankingSort } from "@/lib/teams/ranking";

// Columna de la vista y desempates de cada orden.
const ORDER: Record<RankingSort, string[]> = {
  jugadas: ["jugadas", "ganadas"],
  ganadas: ["ganadas", "porcentaje_victorias"],
  perdidas: ["perdidas", "jugadas"],
  porcentaje: ["porcentaje_victorias", "jugadas"],
  podios: ["podios", "campeonatos", "subcampeonatos"],
};

function fail(error: unknown): never {
  throw new Error("No se pudieron leer las estadísticas", { cause: error });
}

export type TeamStats = Awaited<ReturnType<typeof getRanking>>[number];

/** Equipos con al menos una serie o un podio. */
export async function getRanking({
  sort,
  query,
}: {
  sort: RankingSort;
  query: string;
}) {
  const supabase = await createClient();
  let request = supabase
    .from("estadisticas_equipos")
    .select(
      "nombre, slug, disuelto_en, jugadas, ganadas, perdidas, porcentaje_victorias, campeonatos, subcampeonatos, terceros, podios",
    );
  // Escapa los comodines del texto buscado.
  if (query) request = request.ilike("nombre", `%${query.replace(/[\\%_]/g, "\\$&")}%`);
  for (const column of ORDER[sort]) {
    request = request.order(column, { ascending: false, nullsFirst: false });
  }
  const { data, error } = await request.order("nombre");
  if (error) fail(error);

  // La vista no trae el logo ni el tag: se piden aparte, por equipo.
  const slugs = data.map(({ slug }) => slug!);
  const extras =
    slugs.length === 0
      ? { data: [], error: null }
      : await supabase.from("equipos").select("slug, logo_ruta, tag").in("slug", slugs);
  if (extras.error) fail(extras.error);
  const extrasBySlug = new Map(extras.data.map((team) => [team.slug, team]));

  return data.map((row) => ({
    name: row.nombre,
    slug: row.slug,
    logoUrl: logoUrl(extrasBySlug.get(row.slug!)?.logo_ruta),
    tag: extrasBySlug.get(row.slug!)?.tag ?? null,
    isDissolved: row.disuelto_en !== null,
    played: row.jugadas!,
    won: row.ganadas!,
    lost: row.perdidas!,
    winRate: row.porcentaje_victorias,
    titles: row.campeonatos!,
    runnerUps: row.subcampeonatos!,
    thirds: row.terceros!,
    podiums: row.podios!,
  }));
}

/** Torneos finalizados, para filtrar el salón de la fama. */
export async function getFinishedTournaments() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("torneos")
    .select("nombre, slug")
    .eq("estado", "finalizado")
    .order("inicio_en", { ascending: false });
  if (error) fail(error);
  return data.map(({ nombre, slug }) => ({ name: nombre, slug }));
}

/** Podio de un torneo finalizado; null si no existe o no ha terminado. */
export async function getTournamentPodium(slug: string) {
  const supabase = await createClient();
  const { data: tournament, error } = await supabase
    .from("torneos")
    .select("id, nombre, slug, inicio_en")
    .eq("slug", slug)
    .eq("estado", "finalizado")
    .maybeSingle();
  if (error) fail(error);
  if (!tournament) return null;

  const { data: entries, error: entriesError } = await supabase
    .from("inscripciones")
    .select("lugar, equipos(nombre, slug, logo_ruta)")
    .eq("torneo_id", tournament.id)
    .eq("estado", "confirmada")
    .lte("lugar", 3)
    .order("lugar");
  if (entriesError) fail(entriesError);

  return {
    name: tournament.nombre,
    slug: tournament.slug,
    startsAt: tournament.inicio_en,
    places: entries.map((entry) => ({
      place: entry.lugar!,
      team: {
        name: entry.equipos.nombre,
        slug: entry.equipos.slug,
        logoUrl: logoUrl(entry.equipos.logo_ruta),
      },
    })),
  };
}
