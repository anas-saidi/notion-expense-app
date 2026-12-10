import { describe, expect, it } from "vitest";
import { projectJointRebalance } from "./rebalance-impact";
import { contributionLedger, type ContributionAgreement } from "./contribution-agreements";
import { planReleaseTargets } from "./plan-addition";
import type { Account, Transaction } from "../app/components/app-types";

const month = "2026-12";
const accounts = [
  { id: "a", label: "Hubby Account" }, { id: "s", label: "Wife Account" }, { id: "j", label: "Joined Account" },
] as Account[];
const agreement: ContributionAgreement = {
  month, targets: { anas: 2000, salma: 2000 }, original: { anas: 2000, salma: 2000 },
  shares: { anas: .65, salma: .35 }, confirmedAt: "", updatedAt: "", version: "sample",
};
function transfer(id: string, amount: number, fromAccountId: string, toAccountId = "j", date = month + "-10"): Transaction {
  return { id, name: id, amount, fromAccountId, toAccountId, date, type: "Transfer", category: null, accountId: null };
}
const input = {
  balance: -558, releases: [528], topUp: 0, agreements: [agreement], month, accounts, categories: [], advanceReserve: 4,
  transactions: [transfer("a", 1677, "a"), transfer("s", 2004, "s")],
};
describe("Rebalance confirmation", () => {
  it("keeps the 558 MAD gap after a 528 MAD release is offset by 323 less due and 205 more reserved", () => {
    expect(projectJointRebalance(input)).toEqual({ beforeShort: 558, afterShort: 558, released: 528, lessDue: 323, extraReserve: 205 });
  });
  it("preserves the gap for transfers between joint jars", () => {
    expect(projectJointRebalance({ ...input, releases: [] })?.afterShort).toBe(558);
  });
  it("uses actual capped targets rather than assuming the full release reduces dues", () => {
    const tiny = { ...agreement, targets: { anas: 10, salma: 5 } };
    expect(projectJointRebalance({ ...input, agreements: [tiny], transactions: [], advanceReserve: 0 })?.afterShort).toBe(45);
  });
  it("uses each release’s exact rounding rules", () => {
    expect(planReleaseTargets(planReleaseTargets(agreement.targets, agreement.shares, .01), agreement.shares, .01))
      .toEqual({ anas: 1999.98, salma: 2000 });
  });
  it("reallocates existing repayments across months using the live ledger’s rules", () => {
    const past = { ...agreement, month: "2026-11" };
    const transactions = [
      ...input.transactions,
      transfer("older", 2020, "s", "j", "2026-11-10"),
      { ...transfer("paid", 50, "j", "s"), contributionRepaymentId: "repayment-id" },
    ];
    const agreements = [past, agreement];
    const ledger = contributionLedger(accounts, [], transactions, agreements, month);
    expect(ledger.outstanding.salma).toBe(0);
    expect(projectJointRebalance({ ...input, agreements, transactions, advanceReserve: 0 })?.extraReserve).toBe(179);
  });
  it("never presents an estimate with unconfirmed dues", () => {
    expect(projectJointRebalance({ ...input, agreements: [] })).toBeNull();
  });
});
