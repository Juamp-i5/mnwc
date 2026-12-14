import "server-only";
import { cache } from "react";
import { emailSource } from "@/lib/auth/email";
import { PODIUM, sortAchievements } from "@/lib/profile/achievements";
import { SOCIAL_NETWORK_KEYS, type SocialLinks } from "@/lib/profile/social";
import { getLinkedAccounts } from "@/lib/riot/server";
import { AVATAR_BUCKET } from "@/lib/profile/avatar";
import { sortLanguages } from "@/lib/profile/details";
import { createClient } from "@/lib/supabase/server";
import { formatMembership } from "@/lib/teams/format";
import { LOGO_BUCKET } from "@/lib/teams/logo";
import { describeExit, type ExitReason, toContract } from "@/lib/teams/contracts";
import { describeTitles, type Position } from "@/lib/teams/positions";
import { type GameRole, type RosterType } from "@/lib/teams/schemas";
import { type Availability, type TransferRole } from "@/lib/transfers/options";

function fail(error: unknown): never {
  throw new Error("No se pudo leer el perfil", { cause: error });
}

type Client = Awaited<ReturnType<typeof createClient>>;

function avatarUrl(supabase: Client, path: string | null) {
  return path && supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Lo que el usuario edita de su perfil, incluidos sus datos privados. */
export async function getProfileDetails(userId: string) {
  const supabase = await createClient();
  const [profile, privateData, messages] = await Promise.all([
    supabase
      .from("perfiles")
      .select(
        "avatar_ruta, nacionalidad, servidor_principal, fecha_nacimiento_publica, perfiles_idiomas(idioma)",
      )
      .eq("id", userId)
      .single(),
    // RLS solo le muestra los suyos.
    supabase
      .from("perfiles_privados")
      .select("fecha_nacimiento, celular")
      .eq("perfil_id", userId)
      .maybeSingle(),
    // Privada: sin fila, recibe de todos.
    supabase
      .from("preferencias_mensajes")
      .select("mensajes_directos")
      .eq("perfil_id", userId)
      .maybeSingle(),
  ]);
  if (profile.error) fail(profile.error);
  if (privateData.error) fail(privateData.error);
  if (messages.error) fail(messages.error);

  return {
    avatarUrl: avatarUrl(supabase, profile.data.avatar_ruta),
    nationality: profile.data.nacionalidad,
    server: profile.data.servidor_principal,
    languages: profile.data.perfiles_idiomas.map(({ idioma }) => idioma),
    birthDate: privateData.data?.fecha_nacimiento ?? null,
    // Si la hizo pública, hay una copia en su perfil.
    showBirthDate: profile.data.fecha_nacimiento_publica !== null,
    phone: privateData.data?.celular ?? null,
    directMessages: messages.data?.mensajes_directos ?? "todos",
  };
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
    SOCIAL_NETWORK_KEYS.map((network) => [network, saved.get(network) ?? ""]),
  ) as SocialLinks;
}

/** Perfil público por nombre de usuario, sin importar mayúsculas; null si no existe. */
export const getPublicProfile = cache(async (username: string) => {
  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from("perfiles")
    .select(
      "id, nombre_usuario, avatar_ruta, nacionalidad, servidor_principal, fecha_nacimiento_publica, perfiles_idiomas(idioma)",
    )
    // Escapa los comodines: _ es válido en un nombre de usuario.
    .ilike("nombre_usuario", username.replace(/[\\%_]/g, "\\$&"))
    .is("anonimizado_en", null)
    .maybeSingle();
  if (error) fail(error);
  if (!profile) return null;

  const [accounts, links, teams, podiums, listing, discord, contracts] = await Promise.all([
    getLinkedAccounts(profile.id),
    getSocialLinks(profile.id),
    supabase
      .from("jugadores_equipos")
      .select("tipo, rol_juego, es_capitan, cargo, equipos!inner(nombre, slug, logo_ruta, disuelto_en)")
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
    // Su ficha de fichajes, si publicó una: de ahí salen sus roles.
    supabase
      .from("fichas_jugadores")
      .select("roles, disponibilidad")
      .eq("perfil_id", profile.id)
      .maybeSingle(),
    // Solo si el jugador marcó «Mostrar mi Discord»; la base además lo esconde
    // a los anónimos. El filtro hace que el propio jugador vea lo mismo que
    // los demás.
    supabase
      .from("discord_perfiles")
      .select("usuario")
      .eq("perfil_id", profile.id)
      .eq("mostrar", true)
      .maybeSingle(),
    // Públicos: los vigentes y los que ya terminaron.
    supabase
      .from("contratos_con_torneos")
      .select(
        "id, termina_el, torneos, torneos_jugados, salida_en, motivo_salida, antes_de_tiempo, equipos(nombre, slug)",
      )
      .eq("perfil_id", profile.id)
      .order("inicia_en", { ascending: false }),
  ]);
  if (teams.error) fail(teams.error);
  if (podiums.error) fail(podiums.error);
  if (listing.error) fail(listing.error);
  if (discord.error) fail(discord.error);
  if (contracts.error) fail(contracts.error);

  const current = contracts.data.filter(({ salida_en }) => salida_en === null);

  return {
    id: profile.id,
    username: profile.nombre_usuario,
    avatarUrl: avatarUrl(supabase, profile.avatar_ruta),
    nationality: profile.nacionalidad,
    server: profile.servidor_principal,
    languages: sortLanguages(profile.perfiles_idiomas.map(({ idioma }) => idioma)),
    accounts,
    links,
    discord: discord.data?.usuario ?? null,
    // Nula salvo que el jugador la haya hecho pública.
    birthDate: profile.fecha_nacimiento_publica,
    roles: (listing.data?.roles ?? []) as TransferRole[],
    availability: (listing.data?.disponibilidad ?? []) as Availability[],
    teams: teams.data.map((row) => ({
      name: row.equipos.nombre,
      slug: row.equipos.slug,
      logoUrl:
        row.equipos.logo_ruta &&
        supabase.storage.from(LOGO_BUCKET).getPublicUrl(row.equipos.logo_ruta).data
          .publicUrl,
      type: row.tipo as RosterType,
      role: row.rol_juego as GameRole | null,
      // Los CHECK de la base garantizan estos valores.
      titles: describeTitles({
        position: row.cargo as Position | null,
        isCaptain: row.es_capitan,
      }),
      membership: formatMembership(
        row.tipo as RosterType,
        row.rol_juego as GameRole | null,
      ),
      contract: toContract(current.find(({ equipos }) => equipos?.slug === row.equipos.slug)),
    })),
    // Los que ya terminaron, del más nuevo al más viejo.
    pastContracts: contracts.data.flatMap((row) =>
      row.salida_en === null || !row.equipos
        ? []
        : [
            {
              id: row.id,
              team: row.equipos,
              plan: { endsOn: row.termina_el, tournaments: row.torneos },
              endedAt: row.salida_en,
              // Los CHECK de la base garantizan estos valores.
              exit: describeExit(row.motivo_salida as ExitReason, row.antes_de_tiempo === true),
              early: row.antes_de_tiempo === true,
            },
          ],
    ),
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

/**
 * El Discord vinculado a la cuenta, si lo muestra en su perfil y si lo puede
 * quitar: solo si tiene otra forma de entrar. El usuario sale de la misma
 * copia que el perfil público.
 */
export async function getMyDiscord(userId: string) {
  const supabase = await createClient();
  const [discord, identities] = await Promise.all([
    supabase
      .from("discord_perfiles")
      .select("usuario, mostrar")
      .eq("perfil_id", userId)
      .maybeSingle(),
    supabase.auth.getUserIdentities(),
  ]);
  if (discord.error) fail(discord.error);
  // Si Auth no responde, solo se esconde «Desvincular».
  const list = identities.data?.identities ?? [];
  const username = discord.data?.usuario ?? null;
  return {
    username,
    shown: discord.data?.mostrar ?? false,
    canUnlink: username !== null && list.length > 1,
  };
}

/**
 * El correo de la cuenta y de qué proveedor viene. Privado: solo lo ve el
 * jugador (y los admins, con correo_de_perfil).
 */
export async function getMyEmail() {
  const supabase = await createClient();
  const [user, identities] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.getUserIdentities(),
  ]);
  const email = user.data.user?.email;
  return {
    email: email ?? null,
    source: emailSource(email, identities.data?.identities ?? []),
  };
}

/** El correo de otro jugador; la base solo se lo da a un admin. */
export async function getProfileEmail(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("correo_de_perfil", { p_perfil_id: userId });
  if (error) fail(error);
  return data;
}

/** El celular de otro jugador; la base solo se lo da a un admin. */
export async function getProfilePhone(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("celular_de_perfil", { p_perfil_id: userId });
  if (error) fail(error);
  return data;
}
