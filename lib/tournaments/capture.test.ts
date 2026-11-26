import { describe, expect, it } from "vitest";
import {
  capturePath,
  isCapturePath,
  validateCapture,
} from "@/lib/tournaments/capture";

const UUID = "11111111-2222-4333-8444-555555555555";

describe("validateCapture", () => {
  it("acepta hasta 2 MB", () => {
    expect(validateCapture({ type: "image/png", size: 2_097_152 })).toBeUndefined();
  });

  it.each([
    [{ type: "image/png", size: 2_097_153 }, "2 MB"],
    [{ type: "image/gif", size: 10 }, "PNG, JPEG o WebP"],
    [{ type: "image/png", size: 0 }, "vacío"],
  ])("rechaza %j", (file, message) => {
    expect(validateCapture(file)).toContain(message);
  });
});

describe("capturePath", () => {
  it("va en la carpeta del partido", () => {
    const path = capturePath(9, "image/jpeg", UUID);
    expect(path).toBe(`9/${UUID}.jpg`);
    expect(isCapturePath(9, path)).toBe(true);
    expect(isCapturePath(8, path)).toBe(false);
  });

  it.each(["9/captura.png", `9/${UUID}.png/x`, `../9/${UUID}.png`, ""])(
    "rechaza %j",
    (path) => {
      expect(isCapturePath(9, path)).toBe(false);
    },
  );
});
