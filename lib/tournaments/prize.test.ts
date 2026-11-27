import { describe, expect, it } from "vitest";
import {
  describePrizeState,
  isProofPath,
  proofPath,
  validateProof,
} from "@/lib/tournaments/prize";

const UUID = "11111111-2222-4333-8444-555555555555";

describe("validateProof", () => {
  it.each(["application/pdf", "image/png", "image/jpeg", "image/webp"])("acepta %s", (type) => {
    expect(validateProof({ type, size: 5_242_880 })).toBeUndefined();
  });

  it.each([
    [{ type: "application/pdf", size: 5_242_881 }, "5 MB"],
    [{ type: "text/html", size: 10 }, "PDF"],
  ])("rechaza %j", (file, message) => {
    expect(validateProof(file)).toContain(message);
  });
});

describe("proofPath", () => {
  it("va en la carpeta del pago, con su extensión", () => {
    const path = proofPath(7, "application/pdf", UUID);
    expect(path).toBe(`7/${UUID}.pdf`);
    expect(isProofPath(7, path)).toBe(true);
    expect(isProofPath(8, path)).toBe(false);
  });
});

describe("describePrizeState", () => {
  it.each([
    ["pendiente", "Por pagar"],
    ["pagado", "Pagado; falta verificar"],
    ["verificado", "Pagado y verificado"],
    ["anulado", "Anulado"],
  ] as const)("%s", (state, text) => {
    expect(describePrizeState(state)).toBe(text);
  });
});
