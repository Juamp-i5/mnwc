import { describe, expect, it } from "vitest";
import { describeTitles, permissionsFor } from "@/lib/teams/positions";

describe("permissionsFor", () => {
  it("el propietario administra, reporta y es dueño", () => {
    expect(permissionsFor({ position: "propietario", isCaptain: false })).toEqual({
      isOwner: true,
      canManage: true,
      canReport: true,
    });
  });

  it("el manager administra y reporta, pero no es dueño", () => {
    expect(permissionsFor({ position: "manager", isCaptain: false })).toEqual({
      isOwner: false,
      canManage: true,
      canReport: true,
    });
  });

  it("el capitán sin cargo solo reporta", () => {
    expect(permissionsFor({ position: null, isCaptain: true })).toEqual({
      isOwner: false,
      canManage: false,
      canReport: true,
    });
  });

  it("un jugador sin cargo no hace nada de eso", () => {
    expect(permissionsFor({ position: null, isCaptain: false })).toEqual({
      isOwner: false,
      canManage: false,
      canReport: false,
    });
  });
});

describe("describeTitles", () => {
  it.each([
    [{ position: "propietario", isCaptain: true }, "Propietario · Capitán"],
    [{ position: "manager", isCaptain: false }, "Manager"],
    [{ position: null, isCaptain: true }, "Capitán"],
    [{ position: null, isCaptain: false }, ""],
  ] as const)("%o se muestra como %s", (member, text) => {
    expect(describeTitles(member)).toBe(text);
  });
});
