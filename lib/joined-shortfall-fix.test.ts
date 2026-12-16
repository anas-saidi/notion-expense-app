import { describe, expect, it, vi } from "vitest";
import { proposeJoinedShortfallFix } from "./joined-shortfall-fix";
import type { ContributionAgreement } from "./contribution-agreements";

const shares = { anas: .65, salma: .35 };
const baseline = { anas: 1300, salma: 700 };
const agreement: ContributionAgreement = {
  month: "2026-12", original: baseline, targets: baseline, shares,
  confirmedAt: "", updatedAt: "", version: "agreement-version",
};
const fixture = { balance: -89, shares, baseline };

describe("prefilled Joined shortfall resolution", () => {
  it("uses exact cents and opens with both new agreed totals", () => {
    const result = proposeJoinedShortfallFix({
      ...fixture, agreement, projectBalance: ({ anas, salma }) => anas + salma - 2089,
    });
    expect(result).toEqual({
      agreement, shares, gap: 89, targets: { anas: 1357.85, salma: 731.15 },
    });
  });
  it("can prefill the first agreement without claiming it already exists", () => {
    const result = proposeJoinedShortfallFix({
      ...fixture, balance: -89.01, projectBalance: () => 0,
    });
    expect(result?.agreement).toBeUndefined();
    expect(result?.targets).toEqual({ anas: 1357.86, salma: 731.15 });
  });
  it.each([-2, 2, null, Number.NaN])("doesn't promise a fix if projection is %s", (projected) => {
    expect(proposeJoinedShortfallFix({ ...fixture, agreement, projectBalance: () => projected })).toBeNull();
  });
  it("does not invent a split or a fix with invalid data", () => {
    const projectBalance = vi.fn(() => 0);
    for (const input of [
      { balance: 0 }, { balance: Number.NaN },
      { shares: { anas: .65, salma: .4 } }, { shares: { anas: .65, salma: Number.NaN } },
      { baseline: { anas: -1, salma: 2 } },
    ]) expect(proposeJoinedShortfallFix({ ...fixture, ...input, projectBalance })).toBeNull();
    expect(projectBalance).not.toHaveBeenCalled();
  });
});
