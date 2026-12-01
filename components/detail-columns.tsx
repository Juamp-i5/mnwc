/**
 * Dos columnas para las páginas de detalle: el contenido a la izquierda y
 * los datos fijos a la derecha. En pantallas angostas, los datos van arriba.
 */
export function DetailColumns({
  side,
  children,
}: {
  side: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid min-w-0 gap-6 lg:order-2">{side}</div>
      <div className="grid min-w-0 gap-8 lg:order-1">{children}</div>
    </div>
  );
}
