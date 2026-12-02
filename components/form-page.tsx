import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Página de formularios: título arriba, con enlace de regreso y acciones a la
 * derecha, y debajo las secciones (FormSection).
 */
export function FormPage({
  title,
  description,
  back,
  actions,
  narrow = false,
  children,
}: {
  title: string;
  description?: string;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
  /** Para formularios de una sola sección. */
  narrow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main
      className={cn(
        "mx-auto grid w-full content-start gap-2 px-5 pb-16 pt-8 sm:px-8",
        narrow ? "max-w-3xl" : "max-w-5xl",
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-6">
        <div className="grid gap-1.5">
          {back && (
            <Link
              href={back.href}
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              ← {back.label}
            </Link>
          )}
          <h1 className="text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
          {description && <p className="max-w-[65ch] text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </main>
  );
}
