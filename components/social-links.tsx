import { CopyHandleButton } from "@/components/copy-handle-button";
import { DiscordCopyButton } from "@/components/discord-copy-button";
import { DotSeparator } from "@/components/dot-separator";
import { SocialIcon } from "@/components/social-icon";
import { SOCIAL_ICON_CLASS } from "@/components/social-icon-class";
import { SocialLinksEditor } from "@/components/social-links-editor";
import { socialLinkList, type SocialLinks } from "@/lib/profile/social-networks";

/** Las redes de un perfil o un equipo, para su formulario. */
export function SocialLinkFields({ values }: { values: SocialLinks }) {
  return <SocialLinksEditor values={values} />;
}

/**
 * Los logos de las redes que tienen usuario, sin recuadro y separados por un
 * punto; nada si no hay ninguna. Discord, si está vinculado, va primero y se
 * copia al picarle.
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
    <ul aria-label="Redes" className="-ml-2.5 flex flex-wrap items-center">
      {discord && (
        <li>
          <DiscordCopyButton username={discord} />
        </li>
      )}
      {items.map(({ network, label, handle, url }, index) => (
        <li key={network} className="flex items-center">
          {(discord || index > 0) && <DotSeparator />}
          {url === null ? (
            <CopyHandleButton label={label} handle={handle}>
              <SocialIcon network={network} className="size-[18px]" />
            </CopyHandleButton>
          ) : (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title={`${label}: ${handle}`}
            className={SOCIAL_ICON_CLASS}
          >
            <SocialIcon network={network} className="size-[18px]" />
            <span className="sr-only">
              {label} {handle} (se abre en otra pestaña)
            </span>
          </a>
          )}
        </li>
      ))}
    </ul>
  );
}
