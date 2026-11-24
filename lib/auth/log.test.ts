import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logAuthFailure } from "@/lib/auth/log";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const logged = () => vi.mocked(console.error).mock.calls.flat().join(" ");

describe("logAuthFailure", () => {
  it("registra el paso y la causa", () => {
    logAuthFailure("canje", { code: "bad_code", message: "expired", status: 400 });
    expect(logged()).toContain("canje");
    expect(logged()).toContain("bad_code");
    expect(logged()).toContain("expired");
    expect(logged()).toContain("400");
  });

  it("no registra otros campos, como el token", () => {
    const cause = { message: "x", access_token: "secreto", code: undefined };
    logAuthFailure("canje", cause);
    expect(logged()).not.toContain("secreto");
  });

  it("un texto de la URL no puede crear otra línea ni llenar el registro", () => {
    logAuthFailure("proveedor", { message: `a\nERROR falso${"z".repeat(5000)}` });
    expect(logged()).not.toContain("\n");
    expect(logged().length).toBeLessThan(400);
  });
});
