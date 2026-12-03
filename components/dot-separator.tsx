/** El punto entre dos datos de una línea; los lectores de pantalla lo saltan. */
export function DotSeparator() {
  return (
    <span aria-hidden className="px-0.5 text-muted-foreground/60">
      ·
    </span>
  );
}
