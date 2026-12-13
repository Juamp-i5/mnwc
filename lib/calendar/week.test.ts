import { describe, expect, it } from "vitest";
import {
  groupByDay,
  parseWeek,
  shiftWeek,
  weekDays,
  weekRange,
} from "@/lib/calendar/week";

describe("parseWeek", () => {
  const today = new Date("2026-12-03T15:00:00Z"); // jueves

  it("sin semana, da el lunes de la semana de hoy", () => {
    expect(parseWeek(undefined, today)).toBe("2026-11-30");
  });

  it("cualquier día lleva al lunes de su semana", () => {
    expect(parseWeek("2026-12-13", today)).toBe("2026-12-07"); // domingo
    expect(parseWeek("2026-12-07", today)).toBe("2026-12-07");
  });

  it("una fecha inválida se ignora", () => {
    expect(parseWeek("2026-02-30", today)).toBe("2026-11-30");
    expect(parseWeek("mañana", today)).toBe("2026-11-30");
  });
});

describe("shiftWeek y weekDays", () => {
  it("mueve de lunes a lunes, también entre años", () => {
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
    expect(shiftWeek("2026-12-07", -1)).toBe("2026-11-30");
  });

  it("da los siete días de lunes a domingo", () => {
    expect(weekDays("2026-12-28")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });
});

describe("weekRange", () => {
  it("cubre la semana en cualquier zona: medio día de margen a cada lado", () => {
    expect(weekRange("2026-12-07")).toEqual({
      from: "2026-12-06T10:00:00.000Z",
      to: "2026-12-14T14:00:00.000Z",
    });
  });
});

describe("groupByDay", () => {
  const days = weekDays("2026-12-07");
  const item = (id: string, startsAt: string) => ({ id, startsAt });

  it("pone cada cosa en el día de quien mira, en orden de hora", () => {
    const groups = groupByDay(
      [
        item("tarde", "2026-12-08T02:00:00Z"), // 7 dic, 20:00 en CDMX
        item("temprano", "2026-12-07T16:00:00Z"), // 7 dic, 10:00 en CDMX
        item("martes", "2026-12-08T18:00:00Z"),
      ],
      days,
      "America/Mexico_City",
    );
    expect(groups.get("2026-12-07")?.map((i) => i.id)).toEqual(["temprano", "tarde"]);
    expect(groups.get("2026-12-08")?.map((i) => i.id)).toEqual(["martes"]);
  });

  it("deja fuera lo que cae en otra semana y da días vacíos", () => {
    const groups = groupByDay(
      [item("domingo antes", "2026-12-07T03:00:00Z")], // 6 dic en CDMX
      days,
      "America/Mexico_City",
    );
    expect([...groups.values()].flat()).toEqual([]);
    expect(groups.size).toBe(7);
  });

  const block = (id: string, startsAt: string, endsAt: string) => ({ id, startsAt, endsAt });
  const ids = (groups: Map<string, { id: string }[]>, day: string) =>
    groups.get(day)?.map((i) => i.id);

  it("lo que cruza la medianoche sale en los dos días", () => {
    const groups = groupByDay(
      [block("noche", "2026-12-08T04:00:00Z", "2026-12-08T08:00:00Z")], // 7 dic 22:00 a 8 dic 02:00 en CDMX
      days,
      "America/Mexico_City",
    );
    expect(ids(groups, "2026-12-07")).toEqual(["noche"]);
    expect(ids(groups, "2026-12-08")).toEqual(["noche"]);
  });

  it("lo que empezó el domingo anterior sale el lunes, antes que lo demás", () => {
    const groups = groupByDay(
      [
        block("lunes", "2026-12-07T16:00:00Z", "2026-12-07T18:00:00Z"),
        block("desde el domingo", "2026-12-06T14:00:00Z", "2026-12-07T14:00:00Z"), // 6 dic 08:00 a 7 dic 08:00
      ],
      days,
      "America/Mexico_City",
    );
    expect(ids(groups, "2026-12-07")).toEqual(["desde el domingo", "lunes"]);
  });

  it("lo que termina justo a la medianoche no pasa al día siguiente", () => {
    const groups = groupByDay(
      [block("hasta las 00:00", "2026-12-08T03:00:00Z", "2026-12-08T06:00:00Z")], // 7 dic 21:00 a 00:00
      days,
      "America/Mexico_City",
    );
    expect(ids(groups, "2026-12-07")).toEqual(["hasta las 00:00"]);
    expect(ids(groups, "2026-12-08")).toEqual([]);
  });
});
