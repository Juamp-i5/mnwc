import { describe, expect, it } from "vitest";
import {
  appealSchema,
  cancelSchema,
  registrationSchema,
  releaseSchema,
  resolveAppealSchema,
  scheduleSchema,
  tieSchema,
  tournamentSchema,
} from "@/lib/tournaments/schemas";

const form = {
  nombre: " Copa LAN ",
  descripcion: "",
  formato: "eliminacion_directa",
  rango_min_id: "",
  rango_max_id: "",
  tipo_horario: "fijo",
  // El navegador ya los manda en UTC, desde la zona de quien escribe.
  inscripcion_abre_en: "2026-12-01T16:00:00.000Z",
  inscripcion_cierra_en: "2026-12-08T16:00:00.000Z",
  inicio_en: "2026-12-09T16:00:00.000Z",
  cupo_equipos: "16",
  minimo_equipos: "4",
  cuota: "0",
  tipo_bolsa: "fija",
  bolsa_fija: "0",
};

const variable = {
  tipo_bolsa: "variable",
  cuota: "10",
  bolsa_fija: undefined,
  bolsa_variable: "70",
};

function parse(change: Record<string, unknown> = {}) {
  return tournamentSchema.safeParse({ ...form, ...change });
}

describe("tournamentSchema", () => {
  it("convierte el formulario en columnas", () => {
    expect(parse().data).toEqual({
      nombre: "Copa LAN",
      descripcion: null,
      formato: "eliminacion_directa",
      rango_min_id: null,
      rango_max_id: null,
      tipo_horario: "fijo",
      inscripcion_abre_en: "2026-12-01T16:00:00.000Z",
      inscripcion_cierra_en: "2026-12-08T16:00:00.000Z",
      inicio_en: "2026-12-09T16:00:00.000Z",
      fin_en: null,
      cupo_equipos: 16,
      minimo_equipos: 4,
      cuota_centavos: 0,
      tipo_bolsa: "fija",
      bolsa_fija_centavos: 0,
      bolsa_variable_pb: null,
      equipos_por_grupo: null,
      clasifican_por_grupo: null,
    });
  });

  it("la fecha de fin es opcional", () => {
    expect(parse({ fin_en: "2026-12-12T16:00:00.000Z" }).data?.fin_en).toBe(
      "2026-12-12T16:00:00.000Z",
    );
    expect(parse({ fin_en: "" }).data?.fin_en).toBeNull();
  });

  it("guarda los grupos solo con formato de grupos", () => {
    const groups = { equipos_por_grupo: "4", clasifican_por_grupo: "2" };
    expect(parse({ formato: "grupos", ...groups }).data).toMatchObject({
      equipos_por_grupo: 4,
      clasifican_por_grupo: 2,
    });
    expect(parse(groups).data).toMatchObject({
      equipos_por_grupo: null,
      clasifican_por_grupo: null,
    });
  });

  it.each([
    [{}, "Cada grupo debe tener de 3 a 16 equipos."],
    [{ equipos_por_grupo: "2", clasifican_por_grupo: "1" }, "Cada grupo debe tener de 3 a 16 equipos."],
    [{ equipos_por_grupo: "17", clasifican_por_grupo: "1" }, "Cada grupo debe tener de 3 a 16 equipos."],
    [{ equipos_por_grupo: "4", clasifican_por_grupo: "0" }, "Al menos 1 equipo pasa por grupo."],
    [{ equipos_por_grupo: "4", clasifican_por_grupo: "4" }, "No pueden pasar todos los equipos del grupo."],
  ])("con grupos rechaza %j", (groups, message) => {
    expect(parse({ formato: "grupos", ...groups }).error?.issues[0].message).toBe(
      message,
    );
  });

  it("convierte dinero y porcentaje sin decimales flotantes", () => {
    expect(
      parse({ ...variable, cuota: "19.99", bolsa_variable: "70.1" }).data,
    ).toMatchObject({
      cuota_centavos: 1999,
      bolsa_fija_centavos: null,
      bolsa_variable_pb: 7010,
    });
    expect(parse({ bolsa_fija: "1234.5" }).data?.bolsa_fija_centavos).toBe(
      123450,
    );
  });

  it("ignora el campo de bolsa del otro tipo", () => {
    expect(parse({ bolsa_variable: "80" }).data?.bolsa_variable_pb).toBeNull();
    expect(
      parse({ ...variable, bolsa_fija: "50" }).data?.bolsa_fija_centavos,
    ).toBeNull();
  });

  it.each([
    { cuota: "10", bolsa_fija: "112" },
    variable,
    { ...variable, bolsa_variable: "100" },
    { cupo_equipos: "4" },
    { rango_min_id: "9", rango_max_id: "9" },
    { inicio_en: form.inscripcion_cierra_en },
  ])("acepta el límite exacto: %j", (change) => {
    expect(parse(change).error).toBeUndefined();
  });

  it.each([
    [{ nombre: "ab" }, "entre 3 y 80"],
    [{ nombre: "a".repeat(81) }, "entre 3 y 80"],
    [{ descripcion: "a".repeat(5001) }, "5000 caracteres"],
    [{ formato: "otro" }, "Elige un formato"],
    [{ tipo_horario: "" }, "Elige un tipo de horario"],
    [{ inscripcion_abre_en: "" }, "apertura"],
    [{ inscripcion_cierra_en: "2026-12-08T10:00" }, "cierre"],
    [{ inicio_en: "x" }, "inicio"],
    [{ inscripcion_abre_en: form.inscripcion_cierra_en }, "después de abrir"],
    [{ inicio_en: "2026-12-07T16:00:00.000Z" }, "antes del cierre"],
    [{ fin_en: "2026-12-09T16:00:00.000Z" }, "termina después de empezar"],
    [{ minimo_equipos: "3" }, "al menos 4"],
    [{ minimo_equipos: "" }, "al menos 4"],
    [{ minimo_equipos: "17" }, "mayor que el cupo"],
    [{ cupo_equipos: "4.5" }, "cupo"],
    [{ cupo_equipos: "1025" }, "cupo"],
    [{ rango_min_id: "10", rango_max_id: "9" }, "rango mínimo"],
    [{ rango_min_id: "x" }, "rango"],
    [{ cuota: "" }, "cuota"],
    [{ cuota: "-1" }, "cuota"],
    [{ cuota: "1.999" }, "cuota"],
    [{ cuota: "1,5" }, "cuota"],
    [{ tipo_bolsa: "otra" }, "tipo de bolsa"],
    [{ bolsa_fija: "" }, "monto de la bolsa"],
    [{ bolsa_fija: undefined }, "monto de la bolsa"],
    [{ cuota: "10", bolsa_fija: "111.99" }, "70 %"],
    [{ ...variable, bolsa_variable: "" }, "porcentaje"],
    [{ ...variable, bolsa_variable: "69.99" }, "70 %"],
    [{ ...variable, bolsa_variable: "100.01" }, "100 %"],
    [{ ...variable, cuota: "0" }, "necesita una cuota"],
  ])("rechaza %j", (change, message) => {
    expect(parse(change).error?.issues[0].message).toContain(message);
  });
});

describe("cancelSchema", () => {
  it("limpia el motivo", () => {
    expect(
      cancelSchema.parse({ torneo_id: "7", motivo: " Sin sede " }),
    ).toEqual({ torneo_id: 7, motivo: "Sin sede" });
  });

  it.each([{ motivo: "  " }, { motivo: "a".repeat(501) }, { torneo_id: "0" }])(
    "rechaza %j",
    (change) => {
      const data = { torneo_id: "7", motivo: "Sin sede", ...change };
      expect(cancelSchema.safeParse(data).success).toBe(false);
    },
  );
});

describe("registrationSchema", () => {
  const data = { torneo_id: "7", equipo_id: "8", slug: "copa" };

  it("lee los ids y el torneo", () => {
    expect(registrationSchema.parse(data)).toEqual({
      torneo_id: 7,
      equipo_id: 8,
      slug: "copa",
    });
  });

  it.each([
    { torneo_id: "x" },
    { equipo_id: "0" },
    { slug: "../perfil" },
    { slug: "/otro.com" },
  ])("rechaza %j", (change) => {
    expect(registrationSchema.safeParse({ ...data, ...change }).success).toBe(
      false,
    );
  });
});

describe("releaseSchema", () => {
  const data = {
    inscripcion_id: "7",
    jugador_id: "3f0c8a52-6d0a-4f0e-9a53-0c4f5f1f7a11",
    motivo: " No quería ",
  };

  it("limpia el motivo", () => {
    expect(releaseSchema.parse(data)).toEqual({
      ...data,
      inscripcion_id: 7,
      motivo: "No quería",
    });
  });

  it.each([{ inscripcion_id: "" }, { jugador_id: "7" }, { motivo: " " }])(
    "rechaza %j",
    (change) => {
      expect(releaseSchema.safeParse({ ...data, ...change }).success).toBe(
        false,
      );
    },
  );
});

describe("tieSchema", () => {
  it("lee los puestos de cada participante e ignora lo demás", () => {
    expect(
      tieSchema.parse({
        etapa_id: "4",
        motivo: " Partido extra ",
        puesto_10: "2",
        puesto_20: "1",
        puesto_0: "3",
        otro: "x",
      }),
    ).toEqual({ etapa_id: 4, motivo: "Partido extra", places: { 10: 2, 20: 1 } });
  });
});

describe("scheduleSchema", () => {
  it("programa un partido o le quita la hora", () => {
    expect(
      scheduleSchema.parse({ partido_id: "9", programado_en: "2026-12-06T01:00:00.000Z" }),
    ).toEqual({ partido_id: 9, programado_en: "2026-12-06T01:00:00.000Z" });
    expect(scheduleSchema.parse({ partido_id: "9", programado_en: "" })).toEqual({
      partido_id: 9,
      programado_en: null,
    });
    expect(
      scheduleSchema.safeParse({ partido_id: "9", programado_en: "2026-12-05T19:00" }).success,
    ).toBe(false);
  });
});

describe("appealSchema", () => {
  it("apela por el resultado o por otro problema", () => {
    expect(
      appealSchema.parse({ partido_id: "7", tipo: "resultado", descripcion: "  El marcador está mal  " }),
    ).toEqual({ partido_id: 7, tipo: "resultado", descripcion: "El marcador está mal" });
  });

  it.each([
    [{ tipo: "trampa" }, "Elige de qué es la apelación."],
    [{ descripcion: "Corto" }, "Cuenta qué pasó en al menos 10 caracteres."],
    [{ descripcion: "a".repeat(2001) }, "La descripción debe tener hasta 2000 caracteres."],
  ])("rechaza %o", (change, message) => {
    expect(
      appealSchema.safeParse({
        partido_id: "7",
        tipo: "otro",
        descripcion: "Algo pasó en el partido",
        ...change,
      }).error?.issues[0].message,
    ).toBe(message);
  });
});

describe("resolveAppealSchema", () => {
  it("acepta o rechaza con respuesta", () => {
    expect(
      resolveAppealSchema.parse({ apelacion_id: "3", aceptar: "false", respuesta: " Sin pruebas " }),
    ).toEqual({ apelacion_id: 3, aceptar: false, respuesta: "Sin pruebas" });
    expect(
      resolveAppealSchema.safeParse({ apelacion_id: "3", aceptar: "true", respuesta: "  " })
        .error?.issues[0].message,
    ).toBe("Escribe la respuesta.");
  });
});
