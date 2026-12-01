/** Lista de datos de una página de detalle: etiqueta arriba, valor abajo. */
export function DetailList({ children }: { children: React.ReactNode }) {
  return <dl className="divide-y rounded-xl border bg-card">{children}</dl>;
}

export function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-0.5 px-4 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium">{children}</dd>
    </div>
  );
}
