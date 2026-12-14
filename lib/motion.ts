/**
 * Movimientos que se disparan desde código (no desde una clase de CSS),
 * para repetirlos sin cambiar el DOM. Ver «Movimiento» en DESIGN.md.
 */

/** La misma curva que `ease-out` en tailwind.config.ts. */
export const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Sacudida horizontal corta (3 vaivenes, 300 ms) para señalar un error.
 * Con movimiento reducido no se mueve: el error solo aparece.
 */
export function shake(element: Element) {
  if (prefersReducedMotion()) return;
  element.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-4px)" },
      { transform: "translateX(4px)" },
      { transform: "translateX(-3px)" },
      { transform: "translateX(3px)" },
      { transform: "translateX(-1px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 300, easing: "ease-out" },
  );
}

/**
 * Para `onInvalidCapture` de un formulario: el navegador no lo envía si
 * falta un dato, y el campo que lo frena tiembla.
 */
export function shakeInvalidField(event: { target: EventTarget }) {
  if (event.target instanceof Element) shake(event.target);
}
