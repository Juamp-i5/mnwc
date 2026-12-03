import Link from "next/link";

/** Título de una sección con un enlace opcional a la derecha ("Ver todas"). */
export function SectionHeading({
  id,
  title,
  link,
}: {
  id: string;
  title: string;
  link?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {link && (
        <Link
          href={link.href}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {link.label}
        </Link>
      )}
    </div>
  );
}
