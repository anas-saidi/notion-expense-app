import { cents, money, type ContributionAgreement, type PartnerAmounts } from "./contribution-agreements";
import { planAdditionAmounts } from "./plan-addition";

export type JoinedShortfallDraft = {
  agreement?: ContributionAgreement;
  shares: PartnerAmounts;
  targets: PartnerAmounts;
  gap: number;
};

export function proposeJoinedShortfallFix({
  balance, agreement, shares, baseline, projectBalance,
}: {
  balance: number;
  agreement?: ContributionAgreement;
  shares: PartnerAmounts;
  baseline: PartnerAmounts;
  projectBalance: (targets: PartnerAmounts, shares: PartnerAmounts) => number | null;
}): JoinedShortfallDraft | null {
  if (!Number.isFinite(balance) || cents(balance) >= 0) return null;
  if (![shares.anas, shares.salma].every(value => Number.isFinite(value) && value >= 0 && value <= 1) ||
      Math.abs(shares.anas + shares.salma - 1) > 1e-6) return null;
  const base = agreement?.targets ?? baseline;
  if (![base.anas, base.salma].every(value => Number.isFinite(value) && value >= 0)) return null;
  const gap = money(-balance);
  const add = planAdditionAmounts(gap, shares);
  const targets = { anas: money(base.anas + add.anas), salma: money(base.salma + add.salma) };
  if (targets.anas > 1e9 || targets.salma > 1e9) return null;
  const projected = projectBalance(targets, shares);
  // No promise to resolve (or widen) a gap unless the actual ledger predicts exactly zero.
  if (projected == null || !Number.isFinite(projected) || cents(projected) !== 0) return null;
  return { agreement, shares, targets, gap };
}
