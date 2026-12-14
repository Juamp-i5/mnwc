import { describe, expect, it } from "vitest";
import { emailSource } from "@/lib/auth/email";

describe("emailSource", () => {
  const google = { provider: "google", identity_data: { email: "Lobo@Gmail.com" } };
  const discord = { provider: "discord", identity_data: { email: "lobo@outlook.com" } };

  it("dice de qué proveedor viene el correo de la cuenta", () => {
    expect(emailSource("lobo@gmail.com", [discord, google])).toBe("Google");
    expect(emailSource("lobo@outlook.com", [google, discord])).toBe("Discord");
  });

  it("sin coincidencia, no inventa un proveedor", () => {
    expect(emailSource("otro@correo.com", [google])).toBeNull();
    expect(emailSource(undefined, [google])).toBeNull();
  });
});
