/** Aviso de una sección del inicio sin contenido: ocupa poco y no parece tarjeta. */
export function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed px-5 py-4 text-sm text-muted-foreground">
      {children}
    </p>
  );
}
