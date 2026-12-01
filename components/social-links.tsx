import { ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SOCIAL_NETWORK_KEYS,
  SOCIAL_NETWORKS,
  socialLinkList,
  type SocialLinks,
} from "@/lib/profile/social";

/** Un campo por red, para el formulario de un perfil o de un equipo. */
export function SocialLinkFields({ values }: { values: SocialLinks }) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-sm text-muted-foreground">
        Escribe solo el usuario; deja vacía la que no quieras mostrar.
      </legend>
      {SOCIAL_NETWORK_KEYS.map((network) => (
        <div key={network} className="grid gap-2">
          <Label htmlFor={`red-${network}`}>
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

/** Los enlaces a las redes que tienen usuario; nada si no hay ninguna. */
export function SocialLinkList({ links }: { links: SocialLinks }) {
  const items = socialLinkList(links);
  if (items.length === 0) return null;
  return (
    <ul aria-label="Redes" className="flex flex-wrap gap-x-5 gap-y-2">
      {items.map(({ network, label, handle, url }) => (
        <li key={network}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline decoration-feria-bermellon decoration-2 hover:decoration-current"
          >
            {label}
            <span className="font-normal text-muted-foreground">{handle}</span>
            <ExternalLink aria-hidden className="size-3.5" />
            <span className="sr-only">(se abre en otra pestaña)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
