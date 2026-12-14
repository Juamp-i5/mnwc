/**
 * El nombre de un equipo con su tag (el nombre corto, 2 a 4 caracteres).
 * - Normal: el tag antes del nombre, como en una tabla o una llave.
 * - short: solo el tag, para lugares angostos como la barra de partidos. El
 *   nombre completo queda para lectores de pantalla y al pasar el cursor.
 * Sin tag, solo el nombre.
 */
export function TeamName({
  name,
  tag,
  short = false,
  className,
}: {
  name: string;
  tag: string | null;
  short?: boolean;
  className?: string;
}) {
  if (!tag) return <span className={className}>{name}</span>;
  if (short) {
    return (
      <span title={name} className={className}>
        <span aria-hidden>{tag}</span>
        <span className="sr-only">{name}</span>
      </span>
    );
  }
  return (
    <span className={className}>
      <span
        aria-hidden
        className="mr-1.5 rounded bg-muted px-1 py-0.5 font-mono text-[0.75em] font-semibold text-muted-foreground"
      >
        {tag}
      </span>
      {name}
    </span>
  );
}
