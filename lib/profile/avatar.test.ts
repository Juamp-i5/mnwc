import { describe, expect, it } from "vitest";
import { avatarPath, isAvatarPath } from "@/lib/profile/avatar";

const USER = "00000000-0000-0000-0019-000000000001";
const UUID = "0b6c5d2a-1f3e-4c5b-9a7d-2e8f1c0b4a6d";

describe("avatar", () => {
  it("va en la carpeta del usuario, con un nombre nuevo", () => {
    expect(avatarPath(USER, "image/webp", UUID)).toBe(`${USER}/${UUID}.webp`);
  });

  it.each([
    [`${USER}/${UUID}.png`, true],
    [`otro/${UUID}.png`, false],
    [`${USER}/${UUID}.pdf`, false],
    [`${USER}/x/${UUID}.png`, false],
  ])("%s es suya: %s", (path, expected) => {
    expect(isAvatarPath(USER, path)).toBe(expected);
  });
});
