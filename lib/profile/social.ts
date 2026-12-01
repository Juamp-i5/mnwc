import { z } from "zod";

/** Las redes de redes_perfiles_red_ck, en el orden en que se muestran. */
export const SOCIAL_NETWORKS = {
  twitch: { label: "Twitch", url: "https://www.twitch.tv/" },
  youtube: { label: "YouTube", url: "https://www.youtube.com/@" },
  kick: { label: "Kick", url: "https://kick.com/" },
  x: { label: "X", url: "https://x.com/" },
  tiktok: { label: "TikTok", url: "https://www.tiktok.com/@" },
  instagram: { label: "Instagram", url: "https://www.instagram.com/" },
} as const;

export type SocialNetwork = keyof typeof SOCIAL_NETWORKS;
export type SocialLinks = Record<SocialNetwork, string>;

export const SOCIAL_NETWORK_KEYS = Object.keys(SOCIAL_NETWORKS) as SocialNetwork[];

// Debe coincidir con redes_perfiles_usuario_ck y redes_equipos_usuario_ck.
function handleSchema(label: string) {
  return z
    .string()
    .trim()
    .transform((value) => value.replace(/^@/, ""))
    .refine((value) => !/[/:]/.test(value), {
      error: `Escribe solo el usuario de ${label}, sin el enlace.`,
    })
    .refine((value) => value.length <= 40, {
      error: `El usuario de ${label} tiene hasta 40 caracteres.`,
    })
    .refine((value) => /^[A-Za-z0-9_.-]*$/.test(value), {
      error: `El usuario de ${label} solo lleva letras, números, punto, guion y guion bajo.`,
    });
}

const linksSchema = z.object(
  Object.fromEntries(
    SOCIAL_NETWORK_KEYS.map((network) => [
      network,
      handleSchema(SOCIAL_NETWORKS[network].label),
    ]),
  ) as Record<SocialNetwork, ReturnType<typeof handleSchema>>,
);

/** Una red vacía se quita al guardar. */
export function parseSocialLinks(
  formData: FormData,
): { data: SocialLinks; error?: never } | { error: string; data?: never } {
  const raw = Object.fromEntries(
    SOCIAL_NETWORK_KEYS.map((network) => {
      const value = formData.get(network);
      return [network, typeof value === "string" ? value : ""];
    }),
  );
  const result = linksSchema.safeParse(raw);
  if (!result.success) return { error: result.error.issues[0].message };
  return { data: result.data };
}

export function socialUrl(network: SocialNetwork, handle: string): string {
  return `${SOCIAL_NETWORKS[network].url}${encodeURIComponent(handle)}`;
}

/** Las redes con usuario, en orden y con su enlace. */
export function socialLinkList(links: SocialLinks) {
  return SOCIAL_NETWORK_KEYS.filter((network) => links[network]).map(
    (network) => ({
      network,
      label: SOCIAL_NETWORKS[network].label,
      handle: links[network],
      url: socialUrl(network, links[network]),
    }),
  );
}
