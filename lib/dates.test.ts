import { describe, expect, it } from "vitest";
import { formatDay } from "@/lib/dates";

describe("formatDay", () => {
  it("usa el día de la fecha, sin moverla por la zona horaria", () => {
    expect(formatDay("2008-05-20")).toBe("20 may 2008");
    expect(formatDay("2000-01-01")).toBe("1 ene 2000");
  });
});
