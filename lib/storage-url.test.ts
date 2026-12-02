import { afterEach, describe, expect, it, vi } from "vitest";
import { avatarUrl, logoUrl } from "@/lib/storage-url";

describe("logoUrl y avatarUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("arman la dirección pública del archivo en su bucket", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    expect(logoUrl("7/2f1c.png")).toBe(
      "https://abc.supabase.co/storage/v1/object/public/logos/7/2f1c.png",
    );
    expect(avatarUrl("u1/a.webp")).toBe(
      "https://abc.supabase.co/storage/v1/object/public/avatares/u1/a.webp",
    );
  });

  it("sin archivo no hay dirección", () => {
    expect(logoUrl(null)).toBeNull();
    expect(avatarUrl(undefined)).toBeNull();
  });
});
