import { describe, expect, it } from "vitest";
import { accountHistory } from "./account-history";
import type { Transaction } from "@/app/components/app-types";

const row = (type: Transaction["type"], amount: number, date: string, fields: Partial<Transaction> = {}): Transaction => ({
  id: date + type, name: "Fixture", type, amount, date, category: "category-a", accountId: "wallet-a", ...fields,
});
describe("account history", () => {
  it("compares income and spending by week without counting transfers as either", () => {
    const history = accountHistory([
      row("Income", 105.08, "2026-12-01"),
      row("Expense", 40.09, "2026-12-01"),
      row("Transfer", 12.21, "2026-12-03", { accountId: null, fromAccountId: "wallet-b", toAccountId: "wallet-a" }),
      row("Transfer", 10.30, "2026-12-09", { accountId: null, fromAccountId: "wallet-a", toAccountId: "wallet-b" }),
      row("Transfer", 200, "2026-12-08", { fromAccountId: "wallet-a", toAccountId: "wallet-a" }),
      row("Expense", 1000, "2026-11-30"),
      row("Expense", 1000, "2026-12-14"),
      row("Expense", 1000, "2026-12-02", { accountId: "wallet-b" }),
    ], "wallet-a", "2026-12-01", "2026-12-13");
    expect(history).toEqual({
      count: 4, transferCount: 2, inflow: 117.29, outflow: 50.39, net: 66.9,
      weeks: [{ label: "1–7", income: 105.08, spent: 40.09 }, { label: "8–13", income: 0, spent: 0 }],
      categories: [{ category: "categorya", total: 40.09 }],
    });
  });
  it("places older transactions and end-of-month days in the right groups", () => {
    const history = accountHistory([row("Expense", 15.17, "2026-11-29"), row("Income", 7.13, "2026-11-30")], "wallet-a", "2026-11-01", "2026-11-30");
    expect(history.net).toBe(-8.04);
    expect(history.weeks.map(x => x.label)).toEqual(["1–7", "8–14", "15–21", "22–28", "29–30"]);
    expect(history.weeks[4]).toEqual({ label: "29–30", income: 7.13, spent: 15.17 });
  });
  it("preserves a signed correction and a one-day period", () => {
    const history = accountHistory([row("Expense", -9.05, "2026-12-01")], "wallet-a", "2026-12-01", "2026-12-01");
    expect(history.weeks).toEqual([{ label: "1", income: 0, spent: -9.05 }]);
    expect(history.net).toBe(9.05);
  });
  it("can distinguish a transfer-only period from a truly empty one", () => {
    const history = accountHistory([row("Transfer", 9.05, "2026-12-01", { toAccountId: "wallet-a" })], "wallet-a", "2026-12-01", "2026-12-08");
    expect(history).toMatchObject({ count: 1, transferCount: 1, inflow: 9.05, outflow: 0, net: 9.05 });
    expect(history.weeks.every(w => w.income === 0 && w.spent === 0)).toBe(true);
    expect(accountHistory([], "wallet-a", "2026-12-01", "2026-12-01").count).toBe(0);
  });
});
