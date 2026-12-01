import { splitLinks } from "@/lib/transfers/options";

/** Texto escrito por un usuario, con sus enlaces http(s) como enlaces. */
export function LinkedText({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map(({ text: part, href }, index) =>
        href ? (
          <a
            key={index}
            href={href}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="break-all underline underline-offset-4"
          >
            {part}
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}
