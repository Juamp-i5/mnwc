import { describe, expect, it } from "vitest";
import { privacyNotice } from "@/lib/site-content";

describe("aviso de privacidad", () => {
  const notice = privacyNotice({
    name: "Persona Responsable",
    address: "Calle 1, Ciudad",
    email: "contacto@ejemplo.mx",
  });
  const section = (title: string) =>
    JSON.stringify(notice.sections.find((s) => s.title === title));

  // La ley pide la identidad, el domicilio y un contacto del responsable.
  it("dice quién es el responsable y dónde encontrarlo", () => {
    const who = section("Quién es responsable");
    expect(who).toContain("Persona Responsable");
    expect(who).toContain("Calle 1, Ciudad");
    expect(who).toContain("contacto@ejemplo.mx");
  });

  it("dice a dónde escribir para ejercer tus derechos", () => {
    expect(section("Tus derechos")).toContain("contacto@ejemplo.mx");
  });
});
