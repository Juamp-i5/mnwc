import {
  siInstagram,
  siKick,
  siTiktok,
  siTwitch,
  siX,
  siYoutube,
  type SimpleIcon,
} from "simple-icons";
import { DiscordCopyButton } from "@/components/discord-copy-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SOCIAL_NETWORK_KEYS,
  SOCIAL_NETWORKS,
  socialLinkList,
  type SocialLinks,
  type SocialNetwork,
} from "@/lib/profile/social";

// Logos oficiales de cada red, de Simple Icons (CC0).
const ICONS: Record<SocialNetwork, SimpleIcon> = {
  twitch: siTwitch,
  youtube: siYoutube,
  kick: siKick,
  x: siX,
  tiktok: siTiktok,
  instagram: siInstagram,
};

export function SocialIcon({
  network,
  className,
}: {
  network: SocialNetwork;
  className?: string;
}) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d={ICONS[network].path} />
    </svg>
  );
}

/** Un campo por red, para el formulario de un perfil o de un equipo. */
export function SocialLinkFields({ values }: { values: SocialLinks }) {
  return (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="mb-3 text-sm text-muted-foreground">
        Escribe solo el usuario; deja vacía la que no quieras mostrar.
      </legend>
      {SOCIAL_NETWORK_KEYS.map((network) => (
        <div key={network} className="grid content-start gap-2">
          <Label htmlFor={`red-${network}`} className="flex items-center gap-2">
            <SocialIcon network={network} className="size-4 text-muted-foreground" />
            {SOCIAL_NETWORKS[network].label}
          </Label>
          <Input
            id={`red-${network}`}
            name={network}
            defaultValue={values[network]}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={41}
          />
        </div>
      ))}
    </fieldset>
  );
}

/**
 * Los logos de las redes que tienen usuario; nada si no hay ninguna. Discord,
 * si está vinculado, va primero y se copia al picarle.
 */
export function SocialLinkList({
  links,
  discord = null,
}: {
  links: SocialLinks;
  discord?: string | null;
}) {
  const items = socialLinkList(links);
  if (items.length === 0 && !discord) return null;
  return (
    <ul aria-label="Redes" className="flex flex-wrap gap-1.5">
      {discord && (
        <li>
          <DiscordCopyButton username={discord} />
        </li>
      )}
      {items.map(({ network, label, handle, url }) => (
        <li key={network}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title={`${label}: ${handle}`}
            className="grid size-10 place-items-center rounded-md border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <SocialIcon network={network} className="size-[18px]" />
            <span className="sr-only">
              {label} {handle} (se abre en otra pestaña)
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
