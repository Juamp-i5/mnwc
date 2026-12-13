import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Deferred, Skeleton } from "./skeleton";

function Suspends(): never {
  throw new Promise(() => {});
}

describe("Deferred", () => {
  it("mientras carga, muestra el esqueleto ocupado y anuncia «Cargando…» solo a lectores de pantalla", () => {
    const html = renderToStaticMarkup(
      <Deferred fallback={<Skeleton className="h-8" />}>
        <Suspends />
      </Deferred>,
    );

    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(/<span class="sr-only">Cargando…<\/span>/);
    expect(html).toMatch(/<div aria-hidden="true" class="skeleton[^"]*h-8/);
  });

  it("cuando llega el contenido, lo muestra sin esqueleto ni «Cargando…»", () => {
    const html = renderToStaticMarkup(
      <Deferred fallback={<Skeleton />}>
        <p>Torneo de invierno</p>
      </Deferred>,
    );

    expect(html).toContain("Torneo de invierno");
    expect(html).not.toContain("Cargando…");
    expect(html).not.toContain("skeleton");
    expect(html).not.toContain("aria-busy");
  });

  it("el contenido que llega no queda dentro de un elemento extra", () => {
    const html = renderToStaticMarkup(
      <Deferred fallback={<Skeleton />}>
        <h1>Torneo de invierno</h1>
        <p>Borrador</p>
      </Deferred>,
    );

    expect(html).toBe("<h1>Torneo de invierno</h1><p>Borrador</p>");
  });
});
