/**
 * Dos columnas para las páginas de detalle: el contenido a la izquierda y
 * los datos fijos a la derecha. El HTML va en el mismo orden que se ve, para
 * que el teclado y los lectores de pantalla lo recorran igual; por eso en
 * pantallas angostas los datos quedan debajo del contenido (escritorio primero).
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
      <div className="grid min-w-0 gap-8">{children}</div>
      <div className="grid min-w-0 gap-6">{side}</div>
    </div>
  );
}
