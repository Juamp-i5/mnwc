import "server-only";
import { avatarUrl, logoUrl } from "@/lib/storage-url";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  SOCIAL_NETWORK_KEYS,
  type SocialLinks,
} from "@/lib/profile/social";
import { type TeamFocus } from "@/lib/teams/details";
import { permissionsFor, type Position } from "@/lib/teams/positions";
import { LOGO_BUCKET } from "@/lib/teams/logo";
import { type ContractPlan, toContract } from "@/lib/teams/contracts";
import { playerRankId } from "@/lib/teams/rank";
import { type GameRole, type RosterType } from "@/lib/teams/schemas";
import { rankName } from "@/lib/tournaments/format";

// Los CHECK de la base garantizan estos valores.
function toMembership(row: { tipo: string; rol_juego: string | null }) {
  return {
    type: row.tipo as RosterType,
    role: row.rol_juego as GameRole | null,
  };
}

/** El contrato que propone una invitación, o null si no propone ninguno. */
function toContractPlan(row: {
  contrato_hasta: string | null;
  contrato_torneos: number | null;
}): ContractPlan | null {
  if (!row.contrato_hasta && !row.contrato_torneos) return null;
  return { endsOn: row.contrato_hasta, tournaments: row.contrato_torneos };
}

/** Cargo, etiqueta de capitán y lo que permiten. */
function toPosition(row: { cargo: string | null; es_capitan: boolean }) {
  const member = {
    position: row.cargo as Position | null,
    isCaptain: row.es_capitan,
  };
  return { ...member, ...permissionsFor(member) };
}

function fail(error: unknown): never {
  throw new Error("No se pudieron leer los equipos", { cause: error });
}

/** Invitaciones que el usuario puede responder. */
export const getMyInvitations = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitaciones_equipos")
    .select(
      "id, tipo, rol_juego, nota, contrato_hasta, contrato_torneos, equipos(nombre, slug, logo_ruta)",
    )
    .eq("perfil_id", userId)
    .eq("estado", "pendiente")
    .order("creado_en");
  if (error) fail(error);

  return data.map((row) => ({
    id: row.id,
    team: row.equipos,
    note: row.nota,
    contract: toContractPlan(row),
    ...toMembership(row),
  }));
});

export async function getMyTeams(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jugadores_equipos")
    .select(
      "tipo, rol_juego, es_capitan, cargo, equipos(id, nombre, slug, logo_ruta, equipos_servidores(servidor))",
    )
    .eq("perfil_id", userId)
    .is("salida_en", null)
    .order("creado_en");
  if (error) fail(error);

  return data.map((row) => {
    const { equipos_servidores, ...team } = row.equipos;
    return {
      team: { ...team, servers: equipos_servidores.map(({ servidor }) => servidor) },
      ...toPosition(row),
      ...toMembership(row),
    };
  });
}

/** Equipo público con su roster actual; null si no existe. */
export const getTeam = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: team, error } = await supabase
    .from("equipos")
    .select(
      "id, nombre, logo_ruta, disuelto_en, tag, enfoque, redes_equipos(red, usuario), equipos_servidores(servidor)",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) fail(error);
  if (!team) return null;

  const { data: members, error: membersError } = await supabase
    .from("jugadores_equipos")
    .select(
      "perfil_id, tipo, rol_juego, es_capitan, cargo, perfiles!jugadores_equipos_perfil_id_fkey(nombre_usuario, avatar_ruta, nacionalidad)",
    )
    .eq("equipo_id", team.id)
    .is("salida_en", null)
    .order("creado_en");
  if (membersError) fail(membersError);

  // De qué servidores tiene cuenta cada miembro (dice si el equipo puede
  // jugar) y con qué rango.
  const [
    { data: accounts, error: accountsError },
    { data: ranks, error: ranksError },
    { data: contracts, error: contractsError },
  ] = await Promise.all([
      supabase
        .from("cuentas_riot")
        .select("perfil_id, region, rango_id")
        .in(
          "perfil_id",
          members.map(({ perfil_id }) => perfil_id),
        ),
      supabase.from("rangos").select("id, liga, division"),
      // Los contratos vigentes: públicos, como el roster.
      supabase
        .from("contratos_con_torneos")
        .select("perfil_id, termina_el, torneos, torneos_jugados")
        .eq("equipo_id", team.id)
        .is("salida_en", null),
    ]);
  if (accountsError) fail(accountsError);
  if (ranksError) fail(ranksError);
  if (contractsError) fail(contractsError);
  const servers = team.equipos_servidores.map(({ servidor }) => servidor).toSorted();
  const rankNames = new Map(ranks.map((rank) => [rank.id, rankName(rank)]));

  return {
    id: team.id,
    name: team.nombre,
    servers,
    logoUrl:
      team.logo_ruta &&
      supabase.storage.from(LOGO_BUCKET).getPublicUrl(team.logo_ruta).data
        .publicUrl,
    isDissolved: team.disuelto_en !== null,
    tag: team.tag,
    // Los CHECK de la base garantizan estos valores.
    focus: team.enfoque as TeamFocus,
    links: Object.fromEntries(
      SOCIAL_NETWORK_KEYS.map((network) => [
        network,
        team.redes_equipos.find(({ red }) => red === network)?.usuario ?? "",
      ]),
    ) as SocialLinks,
    members: members.map((row) => {
      const own = accounts.filter(({ perfil_id }) => perfil_id === row.perfil_id);
      // El de su cuenta en el primer servidor del equipo o, sin ella, su mejor rango.
      const rankId = playerRankId(
        own.map(({ region, rango_id }) => ({ server: region, rankId: rango_id })),
        servers[0],
      );
      return {
        userId: row.perfil_id,
        username: row.perfiles.nombre_usuario,
        avatarUrl: avatarUrl(row.perfiles.avatar_ruta),
        nationality: row.perfiles.nacionalidad,
        rank: rankId === null ? null : (rankNames.get(rankId) ?? null),
        contract: toContract(contracts.find(({ perfil_id }) => perfil_id === row.perfil_id)),
        accountServers: own.map(({ region }) => region),
        ...toPosition(row),
        ...toMembership(row),
      };
    }),
  };
});

/** Pendientes que envió el equipo; RLS solo las muestra a su capitán. */
export async function getSentInvitations(teamId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitaciones_equipos")
    .select(
      "id, tipo, rol_juego, contrato_hasta, contrato_torneos, perfiles!invitaciones_equipos_perfil_id_fkey(nombre_usuario)",
    )
    .eq("equipo_id", teamId)
    .eq("estado", "pendiente")
    .order("creado_en");
  if (error) fail(error);

  return data.map((row) => ({
    id: row.id,
    username: row.perfiles.nombre_usuario,
    contract: toContractPlan(row),
    ...toMembership(row),
  }));
}

/**
 * El enlace activo: código, cuándo caduca (null: nunca) y cuántos entraron.
 * Solo lo leen el propietario y los managers.
 */
export async function getInviteLink(teamId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("enlaces_invitacion_equipos")
    .select("codigo, caduca_en, entradas_enlaces_invitacion(count)")
    .eq("equipo_id", teamId)
    .is("desactivado_en", null)
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;
  return {
    code: data.codigo,
    expiresAt: data.caduca_en,
    entries: data.entradas_enlaces_invitacion[0]?.count ?? 0,
  };
}

/** A qué equipo lleva un enlace, o null si ya no sirve. */
export async function getInvite(code: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("ver_enlace_invitacion", { p_codigo: code })
    .maybeSingle();
  if (error) fail(error);
  return (
    data && {
      name: data.nombre,
      slug: data.slug,
      logoUrl: logoUrl(data.logo_ruta),
      isMember: data.ya_es_miembro,
    }
  );
}
