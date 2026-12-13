import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DetailColumns } from "./detail-columns";

describe("DetailColumns", () => {
  it("pone el contenido antes que los datos, en el mismo orden que se ve", () => {
    const html = renderToStaticMarkup(
      <DetailColumns side={<p>datos</p>}>
        <p>contenido</p>
      </DetailColumns>,
    );

    expect(html.indexOf("contenido")).toBeLessThan(html.indexOf("datos"));
    expect(html).not.toMatch(/\border-/);
  });
});
