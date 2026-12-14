import "server-only";
import { AVATAR_BUCKET } from "@/lib/profile/avatar";
import { sortLanguages } from "@/lib/profile/details";
import { createClient } from "@/lib/supabase/server";
import { formatMembership } from "@/lib/teams/format";
import { type GameRole, type MemberType } from "@/lib/teams/schemas";
import { getTeamSummaries } from "@/lib/teams/summary";
import { rankName, type Rank } from "@/lib/tournaments/format";
import {
  type Availability,
  type TransferRole,
} from "@/lib/transfers/options";

const LIST_LIMIT = 50;

function fail(error: unknown): never {
  throw new Error("No se pudieron leer los fichajes", { cause: error });
}

export type TransferFilters = {
  role?: TransferRole;
  server?: string;
  language?: string;
  /** En anuncios: el rango de quien busca; salen los que lo incluyen. */
  rankId?: number;
  /** En fichas: el rango (el mejor de sus cuentas) entre estos dos. */
  minRankId?: number;
  maxRankId?: number;
};

const name = (rank: Rank | null) => rank && rankName(rank);

/** Anuncios de equipos que buscan, del más reciente al más viejo. */
export async function getTeamAds(filters: TransferFilters = {}) {
  const supabase = await createClient();
  let request = supabase
    .from("anuncios_equipos")
    .select(
      "id, equipo_id, roles, servidores, idiomas, descripcion, rango_min_id, rango_max_id, actualizado_en, rango_min:rangos!anuncios_equipos_rango_min_id_fkey(liga, division), rango_max:rangos!anuncios_equipos_rango_max_id_fkey(liga, division), equipos!inner(nombre, slug, tag, logo_ruta, disuelto_en)",
    )
    .is("equipos.disuelto_en", null);
  if (filters.role) request = request.contains("roles", [filters.role]);
  if (filters.server) request = request.contains("servidores", [filters.server]);
  if (filters.language) request = request.contains("idiomas", [filters.language]);
  const { data, error } = await request
    .order("actualizado_en", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(error);

  const ads = data.filter(
    ({ rango_min_id: min, rango_max_id: max }) =>
      !filters.rankId ||
      ((min === null || min <= filters.rankId) && (max === null || max >= filters.rankId)),
  );
  const teamIds = ads.map(({ equipo_id }) => equipo_id);
  const [summaries, members] = await Promise.all([
    getTeamSummaries(teamIds.map((id) => ({ id }))),
    teamIds.length === 0
      ? { data: [], error: null }
      : supabase
          .from("jugadores_equipos")
          .select(
            "equipo_id, tipo, rol_juego, perfiles!jugadores_equipos_perfil_id_fkey(nombre_usuario)",
          )
          .in("equipo_id", teamIds)
          .is("salida_en", null)
          .order("creado_en"),
  ]);
  if (members.error) fail(members.error);

  return ads.map((row) => ({
    id: row.id,
    team: { id: row.equipo_id, ...row.equipos },
    roles: row.roles as TransferRole[],
    servers: row.servidores,
    languages: sortLanguages(row.idiomas),
    description: row.descripcion,
    minRank: name(row.rango_min),
    maxRank: name(row.rango_max),
    updatedAt: row.actualizado_en,
    summary: summaries.get(row.equipo_id),
    roster: members.data
      .filter(({ equipo_id }) => equipo_id === row.equipo_id)
      .map((member) => ({
        username: member.perfiles.nombre_usuario,
        // Los CHECK de la base garantizan estos valores.
        membership: formatMembership(
          member.tipo as MemberType,
          member.rol_juego as GameRole | null,
        ),
      })),
  }));
}

/** El anuncio de un equipo, para editarlo; null si no tiene. */
export async function getTeamAd(teamId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("anuncios_equipos")
    .select("roles, servidores, idiomas, descripcion, rango_min_id, rango_max_id")
    .eq("equipo_id", teamId)
    .maybeSingle();
  if (error) fail(error);
  return (
    data && {
      roles: data.roles as TransferRole[],
      servers: data.servidores,
      languages: data.idiomas,
      description: data.descripcion,
      minRankId: data.rango_min_id,
      maxRankId: data.rango_max_id,
    }
  );
}

/** Fichas de jugadores que buscan equipo, de la más reciente a la más vieja. */
export async function getPlayerListings(filters: TransferFilters = {}) {
  const supabase = await createClient();
  let request = supabase
    .from("fichas_jugadores")
    .select(
      "perfil_id, roles, servidores, disponibilidad, nota, actualizado_en, perfiles!inner(nombre_usuario, avatar_ruta, anonimizado_en, perfiles_idiomas(idioma))",
    )
    .is("perfiles.anonimizado_en", null);
  if (filters.role) request = request.contains("roles", [filters.role]);
  if (filters.server) request = request.contains("servidores", [filters.server]);
  const { data, error } = await request
    .order("actualizado_en", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(error);

  const players = data.map(({ perfil_id }) => perfil_id);
  const accounts =
    players.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("cuentas_riot")
          .select("perfil_id, nombre_juego, etiqueta, region, rango_id, rangos(liga, division)")
          .in("perfil_id", players)
          .order("region");
  if (accounts.error) fail(accounts.error);

  return data
    .map((row) => {
      const own = accounts.data.filter(({ perfil_id }) => perfil_id === row.perfil_id);
      const best = own.reduce<number | null>(
        (top, { rango_id }) => (rango_id && (!top || rango_id > top) ? rango_id : top),
        null,
      );
      return {
        userId: row.perfil_id,
        username: row.perfiles.nombre_usuario,
        avatarUrl:
          row.perfiles.avatar_ruta &&
          supabase.storage.from(AVATAR_BUCKET).getPublicUrl(row.perfiles.avatar_ruta).data
            .publicUrl,
        languages: sortLanguages(row.perfiles.perfiles_idiomas.map(({ idioma }) => idioma)),
        roles: row.roles as TransferRole[],
        servers: row.servidores,
        availability: row.disponibilidad as Availability[],
        note: row.nota,
        updatedAt: row.actualizado_en,
        bestRankId: best,
        accounts: own.map((account) => ({
          riotId: `${account.nombre_juego}#${account.etiqueta}`,
          server: account.region,
          rank: account.rangos ? rankName(account.rangos) : "Sin clasificar",
        })),
      };
    })
    .filter(
      (player) =>
        (!filters.language || player.languages.includes(filters.language)) &&
        (!filters.minRankId ||
          (player.bestRankId !== null && player.bestRankId >= filters.minRankId)) &&
        (!filters.maxRankId ||
          (player.bestRankId !== null && player.bestRankId <= filters.maxRankId)),
    );
}

/** La ficha propia, para editarla; null si no tiene. */
export async function getMyListing(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fichas_jugadores")
    .select("roles, servidores, disponibilidad, nota")
    .eq("perfil_id", userId)
    .maybeSingle();
  if (error) fail(error);
  return (
    data && {
      roles: data.roles as TransferRole[],
      servers: data.servidores,
      availability: data.disponibilidad as Availability[],
      note: data.nota,
    }
  );
}

/** Las postulaciones pendientes del jugador, para Fichajes y Mis equipos. */
export async function getMyApplications(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("postulaciones_equipos")
    .select("id, equipo_id, rol, creado_en, equipos(nombre, slug)")
    .eq("perfil_id", userId)
    .eq("estado", "pendiente")
    .order("id", { ascending: false });
  if (error) fail(error);
  return data.map((row) => ({
    id: row.id,
    teamId: row.equipo_id,
    role: row.rol as TransferRole,
    createdAt: row.creado_en,
    team: { name: row.equipos.nombre, slug: row.equipos.slug },
  }));
}

/** Las pendientes de un equipo; la RLS solo se las da a quien lo administra. */
export async function getTeamApplications(teamId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("postulaciones_equipos")
    .select(
      "id, rol, nota, creado_en, perfiles!postulaciones_equipos_perfil_id_fkey(nombre_usuario, avatar_ruta)",
    )
    .eq("equipo_id", teamId)
    .eq("estado", "pendiente")
    .order("id");
  if (error) fail(error);
  return data.map((row) => ({
    id: row.id,
    role: row.rol as TransferRole,
    note: row.nota,
    createdAt: row.creado_en,
    username: row.perfiles.nombre_usuario,
    avatarUrl:
      row.perfiles.avatar_ruta &&
      supabase.storage.from(AVATAR_BUCKET).getPublicUrl(row.perfiles.avatar_ruta).data.publicUrl,
  }));
}
