/** Toldo a rayas con la hilera de foquitos; se enciende una vez al llegar. */
export function Awning() {
  return (
    <div aria-hidden className="relative">
      <div className="drop-shadow-[0_10px_10px_rgb(0_0_0/0.45)]">
        <div className="toldo" />
      </div>
      <div className="foquitos foquitos-encender absolute inset-x-0 top-[3.875rem]" />
    </div>
  );
}
