import type { Account, Category, Transaction } from "../app/components/app-types";
import { contributionLedger, money, type ContributionAgreement } from "./contribution-agreements";
import { planReleaseTargets } from "./plan-addition";

export type JointRebalanceImpact = {
  beforeShort: number;
  afterShort: number;
  released: number;
  lessDue: number;
  extraReserve: number;
};

export function projectJointRebalance({
  balance, releases, topUp, agreements, month, accounts, categories, transactions, advanceReserve,
}: {
  balance: number;
  releases: number[];
  topUp: number;
  agreements: ContributionAgreement[];
  month: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  advanceReserve: number;
}): JointRebalanceImpact | null {
  const agreement = agreements.find(entry => entry.month === month);
  // Without a confirmed agreement the app derives dues from the changing plan.
  // Do not give an "after" figure based on assuming those dues would stay put.
  if (!agreement) return null;
  const released = money(releases.reduce((sum, amount) => sum + amount, 0));
  const targets = releases.reduce((next, amount) => planReleaseTargets(next, agreement.shares, amount), agreement.targets);
  let lessDue = 0;
  let extraReserve = 0;
  if (released > 0) {
    const projected = contributionLedger(accounts, categories, transactions,
      agreements.map(entry => entry === agreement ? { ...entry, targets } : entry), month);
    const credited = projected.months.find(entry => entry.month === month)?.contributed;
    if (!credited) return null;
    for (const partner of ["anas", "salma"] as const) {
      lessDue += Math.max(0, money(agreement.targets[partner] - credited[partner]))
        - Math.max(0, money(targets[partner] - credited[partner]));
    }
    extraReserve = money(projected.outstanding.anas + projected.outstanding.salma - advanceReserve);
  }
  return {
    beforeShort: Math.max(0, money(-balance)),
    afterShort: Math.max(0, money(-balance - released + topUp + lessDue + extraReserve)),
    released,
    lessDue: money(lessDue),
    extraReserve,
  };
}
