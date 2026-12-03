// Sin Zod: lo usan también los componentes del navegador.

/** Regiones del catálogo, para agrupar la lista al agregar una red. */
export const SOCIAL_GROUPS = {
  global: "Globales",
  china: "China",
  corea_japon: "Corea y Japón",
  otras: "Otras",
} as const;

type Network = {
  label: string;
  /** Principio del enlace; null si la red no tiene páginas de perfil: se copia el usuario. */
  url: string | null;
  group: keyof typeof SOCIAL_GROUPS;
  /** Qué escribir, si no es el nombre de usuario de siempre. */
  hint?: string;
};

/**
 * Las redes que se pueden mostrar, en el orden en que se muestran. Deben
 * coincidir con redes_perfiles_red_ck y redes_equipos_red_ck.
 */
export const SOCIAL_NETWORKS = {
  twitch: { label: "Twitch", url: "https://www.twitch.tv/", group: "global" },
  youtube: { label: "YouTube", url: "https://www.youtube.com/@", group: "global" },
  kick: { label: "Kick", url: "https://kick.com/", group: "global" },
  x: { label: "X", url: "https://x.com/", group: "global" },
  tiktok: { label: "TikTok", url: "https://www.tiktok.com/@", group: "global" },
  instagram: { label: "Instagram", url: "https://www.instagram.com/", group: "global" },
  facebook: { label: "Facebook", url: "https://www.facebook.com/", group: "global" },
  threads: { label: "Threads", url: "https://www.threads.net/@", group: "global" },
  bluesky: {
    label: "Bluesky",
    url: "https://bsky.app/profile/",
    group: "global",
    hint: "Tu usuario completo, por ejemplo lobo.bsky.social.",
  },
  reddit: { label: "Reddit", url: "https://www.reddit.com/user/", group: "global" },
  telegram: { label: "Telegram", url: "https://t.me/", group: "global" },
  steam: {
    label: "Steam",
    url: "https://steamcommunity.com/id/",
    group: "global",
    hint: "Tu URL personalizada de Steam.",
  },
  bilibili: {
    label: "Bilibili",
    url: "https://space.bilibili.com/",
    group: "china",
    hint: "Tu UID, el número de tu espacio.",
  },
  douyin: { label: "Douyin", url: null, group: "china", hint: "Tu ID de Douyin." },
  weibo: {
    label: "Weibo",
    url: "https://weibo.com/u/",
    group: "china",
    hint: "Tu UID, el número de tu perfil.",
  },
  xiaohongshu: { label: "Xiaohongshu", url: null, group: "china", hint: "Tu ID de Xiaohongshu." },
  huya: { label: "Huya", url: "https://www.huya.com/", group: "china", hint: "El número de tu sala." },
  douyu: { label: "DouYu", url: "https://www.douyu.com/", group: "china", hint: "El número de tu sala." },
  kuaishou: { label: "Kuaishou", url: null, group: "china", hint: "Tu ID de Kuaishou." },
  qq: { label: "QQ", url: null, group: "china", hint: "Tu número de QQ." },
  wechat: { label: "WeChat", url: null, group: "china", hint: "Tu ID de WeChat." },
  soop: {
    label: "SOOP",
    url: "https://ch.sooplive.co.kr/",
    group: "corea_japon",
    hint: "Tu ID de canal (antes AfreecaTV).",
  },
  chzzk: {
    label: "CHZZK",
    url: "https://chzzk.naver.com/",
    group: "corea_japon",
    hint: "El ID de tu canal.",
  },
  kakaotalk: { label: "KakaoTalk", url: null, group: "corea_japon", hint: "Tu ID de KakaoTalk." },
  line: { label: "LINE", url: null, group: "corea_japon", hint: "Tu ID de LINE." },
  niconico: {
    label: "Niconico",
    url: "https://www.nicovideo.jp/user/",
    group: "corea_japon",
    hint: "El número de tu usuario.",
  },
  vk: { label: "VK", url: "https://vk.com/", group: "otras" },
  trovo: { label: "Trovo", url: "https://trovo.live/s/", group: "otras" },
} as const satisfies Record<string, Network>;

/** Cuántas redes se muestran como máximo; la base lo vuelve a revisar. */
export const MAX_SOCIAL_LINKS = 8;

export type SocialNetwork = keyof typeof SOCIAL_NETWORKS;
export type SocialLinks = Record<SocialNetwork, string>;

export const SOCIAL_NETWORK_KEYS = Object.keys(SOCIAL_NETWORKS) as SocialNetwork[];

/** El enlace al perfil; null si la red no tiene: ahí se copia el usuario. */
export function socialUrl(network: SocialNetwork, handle: string): string | null {
  const { url } = SOCIAL_NETWORKS[network] as Network;
  return url && `${url}${encodeURIComponent(handle)}`;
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
