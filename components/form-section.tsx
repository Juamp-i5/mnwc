import { cn } from "@/lib/utils";

/**
 * Una sección de un formulario: a la izquierda qué es y para qué sirve; a la
 * derecha, los campos en una tarjeta. En pantallas angostas van uno debajo del
 * otro. Con `group`, es un grupo de campos dentro de un formulario más grande.
 */
export function FormSection({
  id,
  title,
  description,
  danger = false,
  group = false,
  children,
}: {
  id: string;
  title: string;
  description?: React.ReactNode;
  danger?: boolean;
  group?: boolean;
  children: React.ReactNode;
}) {
  // Un grupo dentro de un formulario se ordena con su título; no se nombra
  // con él, para que no se confunda con la etiqueta de un campo.
  const Tag = group ? "div" : "section";
  return (
    <Tag
      aria-labelledby={group ? undefined : id}
      className="grid gap-5 border-b py-8 last:border-b-0 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10"
    >
      <div className="grid content-start gap-1.5">
        <h2 id={id} className={cn("text-base font-semibold", danger && "text-destructive")}>
          {title}
        </h2>
        {description && <div className="text-sm text-muted-foreground">{description}</div>}
      </div>
      <div
        className={cn(
          "grid min-w-0 gap-4 rounded-xl border bg-card p-5 sm:p-6",
          danger && "border-destructive/40",
        )}
      >
        {children}
      </div>
    </Tag>
  );
}

/** Campos lado a lado desde pantallas medianas. */
export function FieldRow({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}
