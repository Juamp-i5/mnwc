import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  countryName,
  COUNTRY_CODES,
  languageName,
  parseProfileDetails,
  sortLanguages,
} from "@/lib/profile/details";

function form(entries: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    for (const item of [value].flat()) data.append(key, item);
  }
  return data;
}

const empty = {
  nacionalidad: "",
  servidor: "",
  fecha_nacimiento: "",
  celular: "",
};

describe("parseProfileDetails", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("lee todos los datos y limpia el celular", () => {
    expect(
      parseProfileDetails(
        form({
          nacionalidad: "MX",
          servidor: "LAN",
          idiomas: ["es", "en", "es"],
          fecha_nacimiento: "2008-05-20",
          celular: "+52 1 55-1234-5678",
        }),
      ),
    ).toEqual({
      data: {
        nationality: "MX",
        server: "LAN",
        languages: ["es", "en"],
        birthDate: "2008-05-20",
        showBirthDate: false,
        phone: "+5215512345678",
      },
    });
  });

  it("todo es opcional", () => {
    expect(parseProfileDetails(form(empty))).toEqual({
      data: {
        nationality: null,
        server: null,
        languages: [],
        birthDate: null,
        showBirthDate: false,
        phone: null,
      },
    });
  });

  it("la casilla marcada hace pública la fecha", () => {
    const parsed = parseProfileDetails(
      form({ ...empty, fecha_nacimiento: "2008-05-20", mostrar_nacimiento: "on" }),
    );
    expect(parsed.data?.showBirthDate).toBe(true);
  });

  it("quien cumple 18 hoy puede mostrarla", () => {
    const parsed = parseProfileDetails(
      form({ ...empty, fecha_nacimiento: "2008-12-01", mostrar_nacimiento: "on" }),
    );
    expect(parsed.data?.showBirthDate).toBe(true);
  });

  it("un menor de 18 guarda su fecha, pero no la muestra", () => {
    expect(
      parseProfileDetails(
        form({ ...empty, fecha_nacimiento: "2008-12-02", mostrar_nacimiento: "on" }),
      ),
    ).toEqual({ error: "Debes tener 18 años o más para mostrar tu fecha de nacimiento." });
    expect(
      parseProfileDetails(form({ ...empty, fecha_nacimiento: "2012-03-10" })).data?.birthDate,
    ).toBe("2012-03-10");
  });

  it.each([
    [{ mostrar_nacimiento: "on" }, "Pon tu fecha de nacimiento para mostrarla."],
    [{ nacionalidad: "XX" }, "Elige un país de la lista."],
    [{ servidor: "XX" }, "Elige un servidor de la lista."],
    [{ idiomas: ["klingon"] }, "Elige idiomas de la lista."],
    [{ fecha_nacimiento: "2026-12-02" }, "La fecha de nacimiento no puede ser futura."],
    [{ fecha_nacimiento: "1899-12-31" }, "Escribe una fecha de nacimiento válida."],
    [{ fecha_nacimiento: "2026-02-31" }, "Escribe una fecha de nacimiento válida."],
    [{ celular: "5512345678" }, "Escribe el celular con lada internacional, por ejemplo +52 55 1234 5678."],
  ])("rechaza %o", (change, message) => {
    expect(parseProfileDetails(form({ ...empty, ...change }))).toEqual({
      error: message,
    });
  });
});

describe("nombres", () => {
  it("muestra países e idiomas en español", () => {
    expect(countryName("MX")).toBe("México");
    expect(countryName("BR")).toBe("Brasil");
    expect(languageName("en")).toBe("Inglés");
    expect(languageName("pt")).toBe("Portugués");
  });

  it("tiene los países de LAN", () => {
    for (const code of ["MX", "GT", "SV", "HN", "NI", "CR", "PA", "CO", "VE", "EC", "PE"]) {
      expect(COUNTRY_CODES).toContain(code);
    }
  });
});

describe("sortLanguages", () => {
  it("sigue el orden de la lista: español primero", () => {
    expect(sortLanguages(["en", "pt", "es"])).toEqual(["es", "en", "pt"]);
  });
});
