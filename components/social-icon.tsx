import {
  siBilibili,
  siBluesky,
  siFacebook,
  siInstagram,
  siKakaotalk,
  siKick,
  siKuaishou,
  siLine,
  siNiconico,
  siQq,
  siReddit,
  siSinaweibo,
  siSteam,
  siTelegram,
  siThreads,
  siTiktok,
  siTwitch,
  siVk,
  siWechat,
  siX,
  siXiaohongshu,
  siYoutube,
  type SimpleIcon,
} from "simple-icons";
import { SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/profile/social-networks";
import { cn } from "@/lib/utils";

/*
  Logos oficiales de Simple Icons (CC0). Douyin usa el de TikTok: es la misma
  marca. Las redes sin logo aquí salen con su inicial; para ponerles el suyo,
  basta con agregar su SVG en esta lista.
*/
const ICONS: Partial<Record<SocialNetwork, SimpleIcon>> = {
  twitch: siTwitch,
  youtube: siYoutube,
  kick: siKick,
  x: siX,
  tiktok: siTiktok,
  instagram: siInstagram,
  facebook: siFacebook,
  threads: siThreads,
  bluesky: siBluesky,
  reddit: siReddit,
  telegram: siTelegram,
  steam: siSteam,
  bilibili: siBilibili,
  douyin: siTiktok,
  weibo: siSinaweibo,
  xiaohongshu: siXiaohongshu,
  kuaishou: siKuaishou,
  qq: siQq,
  wechat: siWechat,
  kakaotalk: siKakaotalk,
  line: siLine,
  niconico: siNiconico,
  vk: siVk,
};

export function SocialIcon({
  network,
  className,
}: {
  network: SocialNetwork;
  className?: string;
}) {
  const icon = ICONS[network];
  if (icon) {
    return (
      <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path d={icon.path} />
      </svg>
    );
  }
  // Sin logo: su inicial en un recuadro del mismo tamaño que los demás.
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn("overflow-visible", className)}>
      <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <text
        x="12"
        y="12.5"
        textAnchor="middle"
        dominantBaseline="middle"
        fill="currentColor"
        fontSize="12"
        fontWeight="700"
      >
        {SOCIAL_NETWORKS[network].label.charAt(0)}
      </text>
    </svg>
  );
}
