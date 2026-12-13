import { describe, expect, it } from "vitest";
import { accountHistory } from "./account-history";
import type { Transaction } from "@/app/components/app-types";

const row = (type: Transaction["type"], amount: number, date: string, fields: Partial<Transaction> = {}): Transaction => ({
  id: date + type, name: "Fixture", type, amount, date, category: "category-a", accountId: "wallet-a", ...fields,
});
describe("account history", () => {
  it("joins cash movements, totals and expense categories for only the same account and period", () => {
    const history = accountHistory([
      row("Income", 105.08, "2026-12-01"),
      row("Expense", 40.09, "2026-12-02"),
      row("Transfer", 12.21, "2026-12-03", { accountId: null, fromAccountId: "wallet-b", toAccountId: "wallet-a" }),
      row("Transfer", 10.30, "2026-12-09", { accountId: null, fromAccountId: "wallet-a", toAccountId: "wallet-b" }),
      row("Transfer", 200, "2026-12-08", { fromAccountId: "wallet-a", toAccountId: "wallet-a" }),
      row("Expense", 1000, "2026-11-30"),
      row("Expense", 1000, "2026-12-14"),
      row("Expense", 1000, "2026-12-02", { accountId: "wallet-b" }),
    ], "wallet-a", "2026-12-01", "2026-12-13", 100);
    expect(history).toMatchObject({ count: 4, inflow: 117.29, outflow: 50.39, net: 66.9, ticks: [1, 7, 13], lastDay: 13,
      categories: [{ category: "categorya", total: 40.09 }] });
    expect(history.points[0]).toEqual({ day: 0, amount: 33.10 });
    expect(history.points[13]).toEqual({ day: 13, amount: 100 });
  });
  it("keeps a negative past period as net movement and does not invent an opening balance", () => {
    const history = accountHistory([row("Expense", 15.17, "2026-11-29")], "wallet-a", "2026-11-01", "2026-11-30", null);
    expect(history.points[0].amount).toBe(0);
    expect(history.points[30].amount).toBe(-15.17);
    expect(history.ticks).toEqual([1, 15, 30]);
  });
  it("leaves an empty period empty and avoids duplicate day labels on day one", () => {
    const history = accountHistory([], "wallet-a", "2026-12-01", "2026-12-01", 50);
    expect(history.count).toBe(0);
    expect(history.ticks).toEqual([1]);
  });
});
