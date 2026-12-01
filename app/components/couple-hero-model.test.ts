import { describe, expect, it } from "vitest";
import type { ContributionStatus } from "./contribution-utils";
import { coupleHeroPartner } from "./couple-hero-model";

const status = (overrides: Partial<ContributionStatus> = {}): ContributionStatus => ({
  anasPlan: 4000, salmaPlan: 4000, anasActual: 2800, salmaActual: 3350,
  anasDue: 1200, salmaDue: 650, anasPersonalDebt: 0, salmaPersonalDebt: 0,
  fundingGap: 1850, openingJointBalance: 0, jointPlan: 8000, partnerRequirement: 8000,
  anasDirectSpend: 0, salmaDirectSpend: 0, anasTransferred: 2800, salmaTransferred: 3350,
  ...overrides,
});
const agreement = { month: "2026-12", targets: { anas: 4000, salma: 4000 }, original: { anas: 4000, salma: 4000 }, shares: { anas: .5, salma: .5 }, confirmedAt: "", updatedAt: "", version: "v1" };

describe("couple hero amounts", () => {
  it("uses confirmed targets for contribution progress and keeps repayment separate", () => {
    expect(coupleHeroPartner(status({ agreement, anasPersonalDebt: 200, anasDue: 1400 }), "anas")).toEqual({ due: 1200, repayment: 200, progress: .7, confirmed: true });
  });
  it("labels an unconfirmed funding gap as an estimate without progress", () => {
    expect(coupleHeroPartner(status({ anasDue: 1400, anasPersonalDebt: 200 }), "anas")).toEqual({ due: 1200, repayment: 200, progress: null, confirmed: false });
  });
  it("clamps progress without treating overpayment as a negative amount due", () => {
    expect(coupleHeroPartner(status({ agreement, anasActual: 4500 }), "anas")).toEqual({ due: 0, repayment: 0, progress: 1, confirmed: true });
    expect(coupleHeroPartner(status({ agreement, anasActual: -100 }), "anas").progress).toBe(0);
  });
  it("does not invent a progress percentage for a zero target", () => {
    expect(coupleHeroPartner(status({ agreement: { ...agreement, targets: { ...agreement.targets, anas: 0 } }, anasActual: 0 }), "anas").progress).toBeNull();
  });
});
