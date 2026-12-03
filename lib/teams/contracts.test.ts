import { describe, expect, it } from "vitest";
import {
  contractStatus,
  contractTerms,
  describeExit,
  isFulfilled,
} from "@/lib/teams/contracts";

const byDate = { endsOn: "2026-12-13", tournaments: null, played: 0 };
const byTournaments = { endsOn: null, tournaments: 3, played: 1 };

describe("contractTerms", () => {
  it("dice hasta cuándo o cuántos torneos", () => {
    expect(contractTerms(byDate)).toBe("hasta el 13 dic 2026");
    expect(contractTerms(byTournaments)).toBe("por 3 torneos");
    expect(contractTerms({ ...byTournaments, tournaments: 1 })).toBe("por 1 torneo");
  });
});

describe("isFulfilled", () => {
  it("por fecha, se cumple el último día del contrato", () => {
    expect(isFulfilled(byDate, "2026-12-12")).toBe(false);
    expect(isFulfilled(byDate, "2026-12-13")).toBe(true);
  });

  it("por torneos, al jugar los acordados", () => {
    expect(isFulfilled(byTournaments, "2026-12-02")).toBe(false);
    expect(isFulfilled({ ...byTournaments, played: 3 }, "2026-12-02")).toBe(true);
  });
});

describe("contractStatus", () => {
  it("muestra cuánto falta o que ya se cumplió", () => {
    expect(contractStatus(byDate, "2026-12-02")).toBe("Hasta el 13 dic 2026");
    expect(contractStatus(byTournaments, "2026-12-02")).toBe("1 de 3 torneos");
    expect(contractStatus(byDate, "2026-12-20")).toBe("Cumplido");
  });
});

describe("describeExit", () => {
  it.each([
    ["salio", true, "Salió antes de terminar su contrato"],
    ["retirado", true, "El equipo lo retiró antes de terminar su contrato"],
    ["disuelto", true, "El equipo se disolvió antes de terminar su contrato"],
    ["salio", false, "Cumplió su contrato"],
    ["retirado", false, "Cumplió su contrato"],
  ] as const)("%s, antes: %s", (reason, early, text) => {
    expect(describeExit(reason, early)).toBe(text);
  });
});
