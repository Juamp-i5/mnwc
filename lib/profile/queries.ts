import "server-only";
import { cache } from "react";
import { PODIUM, sortAchievements } from "@/lib/profile/achievements";
import {
  SOCIAL_NETWORKS,
  socialUrl,
  type SocialLinks,
  type SocialNetwork,
} from "@/lib/profile/social";
import { getLinkedAccount } from "@/lib/riot/server";
import { createClient } from "@/lib/supabase/server";
import { formatMembership } from "@/lib/teams/format";
import { type GameRole, type MemberType } from "@/lib/teams/schemas";

const NETWORKS = Object.keys(SOCIAL_NETWORKS) as SocialNetwork[];

function fail(error: unknown): never {
  throw new Error("No se pudo leer el perfil", { cause: error });
}

/** Redes del usuario; las que no tiene quedan vacías. */
export async function getSocialLinks(userId: string): Promise<SocialLinks> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("redes_perfiles")
    .select("red, usuario")
    .eq("perfil_id", userId);
  if (error) fail(error);

  const saved = new Map(data.map(({ red, usuario }) => [red, usuario]));
  return Object.fromEntries(
    NETWORKS.map((network) => [network, saved.get(network) ?? ""]),
  ) as SocialLinks;
}

/** Perfil público por nombre de usuario, sin importar mayúsculas; null si no existe. */
export const getPublicProfile = cache(async (username: string) => {
  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from("perfiles")
    .select("id, nombre_usuario")
    // Escapa los comodines: _ es válido en un nombre de usuario.
    .ilike("nombre_usuario", username.replace(/[\\%_]/g, "\\$&"))
    .is("anonimizado_en", null)
    .maybeSingle();
  if (error) fail(error);
  if (!profile) return null;

  const [riot, links, teams, podiums] = await Promise.all([
    getLinkedAccount(profile.id),
    getSocialLinks(profile.id),
    supabase
      .from("jugadores_equipos")
      .select("tipo, rol_juego, es_capitan, equipos!inner(nombre, slug, disuelto_en)")
      .eq("perfil_id", profile.id)
      .is("salida_en", null)
      .is("equipos.disuelto_en", null)
      .order("creado_en"),
    supabase
      .from("inscripciones_jugadores")
      .select(
        "inscripciones!inner(lugar, estado, equipos(nombre, slug), torneos!inner(nombre, slug, estado, inicio_en))",
      )
      .eq("jugador_id", profile.id)
      .is("retirado_en", null)
      .eq("inscripciones.estado", "confirmada")
      .lte("inscripciones.lugar", PODIUM)
      .eq("inscripciones.torneos.estado", "finalizado"),
  ]);
  if (teams.error) fail(teams.error);
  if (podiums.error) fail(podiums.error);

  return {
    username: profile.nombre_usuario,
    riot,
    links: NETWORKS.filter((network) => links[network]).map((network) => ({
      network,
      label: SOCIAL_NETWORKS[network].label,
      handle: links[network],
      url: socialUrl(network, links[network]),
    })),
    teams: teams.data.map((row) => ({
      name: row.equipos.nombre,
      slug: row.equipos.slug,
      isCaptain: row.es_capitan,
      // Los CHECK de la base garantizan estos valores.
      membership: formatMembership(
        row.tipo as MemberType,
        row.rol_juego as GameRole | null,
      ),
    })),
    achievements: sortAchievements(
      podiums.data.flatMap(({ inscripciones: entry }) =>
        entry.lugar === null
          ? []
          : [
              {
                place: entry.lugar,
                tournament: entry.torneos.nombre,
                slug: entry.torneos.slug,
                startsAt: entry.torneos.inicio_en,
                team: entry.equipos,
              },
            ],
      ),
    ),
  };
});
