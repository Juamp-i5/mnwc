import { describe, expect, it } from "vitest";
import { emailLoginMessage, emailSource } from "@/lib/auth/email";

describe("emailLoginMessage", () => {
  const sent = {
    success:
      "Si hay una cuenta con ese correo, te enviamos un enlace para entrar. Ábrelo en este mismo navegador.",
  };

  it("no dice si el correo tiene cuenta", () => {
    expect(emailLoginMessage(null)).toEqual(sent);
    // Supabase rechaza un correo sin cuenta porque no deja crearlas por correo.
    expect(emailLoginMessage({ status: 422, code: "otp_disabled" })).toEqual(sent);
  });

  it("pide esperar si se piden muchos enlaces", () => {
    expect(emailLoginMessage({ status: 429, code: "over_email_send_rate_limit" })).toEqual({
      error: "Ya pediste un enlace hace poco. Espera un minuto y vuelve a intentarlo.",
    });
  });
});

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
