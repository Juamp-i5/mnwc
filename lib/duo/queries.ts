import "server-only";
import { type DuoRole } from "@/lib/duo/options";
import { AVATAR_BUCKET } from "@/lib/profile/avatar";
import { createClient } from "@/lib/supabase/server";
import { rankName } from "@/lib/tournaments/format";
import { parseRecentGames } from "@/lib/riot/rules";
import { winRate } from "@/lib/riot/ladder";

const LIST_LIMIT = 50;

function fail(error: unknown): never {
  throw new Error("No se pudo leer el buscador de duo", { cause: error });
}

export type DuoFilters = {
  server?: string;
  /** El rol de quien publicó. */
  role?: DuoRole;
  /** Un rol que el anuncio busca. */
  wanted?: DuoRole;
  micOnly?: boolean;
  minRankId?: number;
  maxRankId?: number;
};

const AD_FIELDS =
  "id, perfil_id, rol, roles_buscados, microfono, nota, vence_en, actualizado_en, perfiles!inner(nombre_usuario, avatar_ruta, anonimizado_en), cuentas_riot!inner(nombre_juego, etiqueta, region, rango_id, victorias, derrotas, partidas_recientes, rangos(liga, division))";

/** Anuncios vigentes, del más reciente al más viejo. */
export async function getDuoAds(filters: DuoFilters = {}) {
  const supabase = await createClient();
  let request = supabase
    .from("anuncios_duo")
    .select(AD_FIELDS)
    .is("retirado_en", null)
    .gt("vence_en", new Date().toISOString())
    .is("perfiles.anonimizado_en", null);
  if (filters.server)
    request = request.eq("cuentas_riot.region", filters.server);
  if (filters.role) request = request.eq("rol", filters.role);
  if (filters.wanted)
    request = request.contains("roles_buscados", [filters.wanted]);
  if (filters.micOnly) request = request.eq("microfono", true);
  if (filters.minRankId)
    request = request.gte("cuentas_riot.rango_id", filters.minRankId);
  if (filters.maxRankId)
    request = request.lte("cuentas_riot.rango_id", filters.maxRankId);
  const { data, error } = await request
    .order("actualizado_en", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) fail(error);

  return data.map((row) => ({
    id: row.id,
    userId: row.perfil_id,
    username: row.perfiles.nombre_usuario,
    avatarUrl:
      row.perfiles.avatar_ruta &&
      supabase.storage
        .from(AVATAR_BUCKET)
        .getPublicUrl(row.perfiles.avatar_ruta).data.publicUrl,
    riotId: `${row.cuentas_riot.nombre_juego}#${row.cuentas_riot.etiqueta}`,
    server: row.cuentas_riot.region,
    rank: row.cuentas_riot.rangos
      ? rankName(row.cuentas_riot.rangos)
      : "Sin clasificar",
    winRate: winRate(row.cuentas_riot.victorias, row.cuentas_riot.derrotas),
    games:
      row.cuentas_riot.victorias !== null && row.cuentas_riot.derrotas !== null
        ? row.cuentas_riot.victorias + row.cuentas_riot.derrotas
        : null,
    wins: row.cuentas_riot.victorias,
    losses: row.cuentas_riot.derrotas,
    recent: parseRecentGames(row.cuentas_riot.partidas_recientes),
    // Los CHECK de la base garantizan estos valores.
    role: row.rol as DuoRole,
    wanted: row.roles_buscados as DuoRole[],
    hasMic: row.microfono,
    note: row.nota,
    updatedAt: row.actualizado_en,
  }));
}

export type DuoAd = Awaited<ReturnType<typeof getDuoAds>>[number];

export type ApplicationStatus =
  "pendiente" | "aceptada" | "rechazada" | "retirada" | "cerrada";

export const APPLICATION_STATUSES: Record<ApplicationStatus, string> = {
  pendiente: "Pendiente",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  retirada: "Retirada",
  cerrada: "El anuncio se retiró",
};

async function getContact(applicationId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("contacto_duo", { p_postulacion_id: applicationId })
    .maybeSingle();
  if (error) fail(error);
  return (
    data && {
      username: data.nombre_usuario,
      riotId: data.riot_id,
      discordUsername: data.discord_usuario,
      discordId: data.discord_id,
    }
  );
}

export type DuoContact = NonNullable<Awaited<ReturnType<typeof getContact>>>;

/**
 * Lo del jugador: sus anuncios activos (aunque hayan vencido) con las
 * postulaciones que recibió, y las postulaciones que envió.
 */
export async function getMyDuo(userId: string) {
  const supabase = await createClient();
  const [ads, sent] = await Promise.all([
    supabase
      .from("anuncios_duo")
      .select(
        "id, rol, roles_buscados, microfono, nota, vence_en, cuentas_riot(region), postulaciones_duo(id, nota, estado, creado_en, perfiles(nombre_usuario))",
      )
      .eq("perfil_id", userId)
      .is("retirado_en", null)
      .order("id"),
    supabase
      .from("postulaciones_duo")
      .select(
        "id, anuncio_id, nota, estado, anuncios_duo(perfiles(nombre_usuario), cuentas_riot(region))",
      )
      .eq("perfil_id", userId)
      .order("id", { ascending: false })
      .limit(LIST_LIMIT),
  ]);
  if (ads.error) fail(ads.error);
  if (sent.error) fail(sent.error);

  const withContact = async <T extends { id: number; estado: string }>(
    row: T,
  ) => ({
    row,
    contact: row.estado === "aceptada" ? await getContact(row.id) : null,
  });

  const myAds = await Promise.all(
    ads.data.map(async (ad) => ({
      id: ad.id,
      server: ad.cuentas_riot.region,
      role: ad.rol as DuoRole,
      wanted: ad.roles_buscados as DuoRole[],
      hasMic: ad.microfono,
      note: ad.nota,
      expiresAt: ad.vence_en,
      applications: await Promise.all(
        ad.postulaciones_duo
          // Las retiradas no le importan a quien publicó.
          .filter(({ estado }) => estado !== "retirada" && estado !== "cerrada")
          .map(withContact),
      ).then((rows) =>
        rows.map(({ row, contact }) => ({
          id: row.id,
          username: row.perfiles.nombre_usuario,
          note: row.nota,
          status: row.estado as ApplicationStatus,
          contact,
        })),
      ),
    })),
  );

  const mySent = await Promise.all(sent.data.map(withContact)).then((rows) =>
    rows.map(({ row, contact }) => ({
      id: row.id,
      adId: row.anuncio_id,
      username: row.anuncios_duo.perfiles.nombre_usuario,
      server: row.anuncios_duo.cuentas_riot.region,
      note: row.nota,
      status: row.estado as ApplicationStatus,
      contact,
    })),
  );

  return { ads: myAds, sent: mySent };
}
