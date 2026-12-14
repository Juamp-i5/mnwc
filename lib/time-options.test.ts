import { describe, expect, it } from "vitest";
import { timeOptions } from "@/lib/time-options";

describe("timeOptions", () => {
  it("da el día entero cada 15 minutos", () => {
    const times = timeOptions();
    expect(times).toHaveLength(96);
    expect(times.slice(0, 3)).toEqual(["00:00", "00:15", "00:30"]);
    expect(times.at(-1)).toBe("23:45");
  });

  it("conserva una hora guardada fuera de los pasos, en su lugar", () => {
    const times = timeOptions("18:07");
    expect(times).toHaveLength(97);
    expect(times.slice(times.indexOf("18:00"), times.indexOf("18:00") + 3)).toEqual([
      "18:00",
      "18:07",
      "18:15",
    ]);
  });

  it("no repite una hora que ya está", () => {
    expect(timeOptions("18:15")).toHaveLength(96);
  });
});
