import { describe, expect, it } from "vitest";
import { describePlacement, sortAchievements } from "@/lib/profile/achievements";

describe("describePlacement", () => {
  it.each([
    [1, "Campeón"],
    [2, "2.º lugar"],
    [3, "3.º lugar"],
  ])("%i es %s", (place, label) => {
    expect(describePlacement(place)).toBe(label);
  });
});

describe("sortAchievements", () => {
  it("pone primero los mejores lugares y, entre iguales, lo más reciente", () => {
    const items = [
      { place: 2, startsAt: "2026-10-01T00:00:00Z", slug: "b" },
      { place: 1, startsAt: "2026-09-01T00:00:00Z", slug: "a" },
      { place: 2, startsAt: "2026-11-01T00:00:00Z", slug: "c" },
      { place: 1, startsAt: "2026-11-15T00:00:00Z", slug: "d" },
    ];
    expect(sortAchievements(items).map(({ slug }) => slug)).toEqual([
      "d",
      "a",
      "c",
      "b",
    ]);
  });
});
