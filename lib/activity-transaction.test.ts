import { describe, expect, it } from "vitest";
import { canEditActivityTransaction } from "./activity-transaction";
import { mapTransactionPage } from "./transaction-page";
import type { Transaction } from "../app/components/app-types";

const expense: Transaction = {
  id: "fixture", name: "Coffee", type: "Expense", amount: 12.5,
  date: "2026-12-12", accountId: "fixture-account", category: "fixture-category",
};

describe("Activity transaction entry points", () => {
  it("allows a complete expense from its account or category only", () => {
    expect(canEditActivityTransaction(expense, { accountId: "FIXTUREACCOUNT" })).toBe(true);
    expect(canEditActivityTransaction(expense, { categoryId: "fixture-category" })).toBe(true);
    expect(canEditActivityTransaction(expense, { accountId: "other" })).toBe(false);
    expect(canEditActivityTransaction(expense, { categoryId: "other" })).toBe(false);
  });
  it("allows a complete categorized or uncategorized income from its account", () => {
    const income: Transaction = { ...expense, type: "Income", category: null, incomeUse: "unassigned" };
    expect(canEditActivityTransaction(income, { accountId: "fixture-account" })).toBe(true);
    expect(canEditActivityTransaction(income, { categoryId: "fixture-category" })).toBe(false);
  });
  it("does not enter editors for transfers, legacy types, deposits or repayments", () => {
    const rows: Partial<Transaction>[] = [{ type: "Transfer" }, { type: null },
      { savingsFundingOperation: "deposit" }, { contributionRepaymentId: "repayment" }];
    for (const override of rows) expect(canEditActivityTransaction({ ...expense, ...override }, { accountId: "fixture-account" })).toBe(false);
  });
  it("does not construct edit data from displayed fallback labels, accounts, or dates", () => {
    const expected = { categoryId: expense.category! };
    const props = {
      Type: { select: { name: "Expense" } },
      Amount: { number: expense.amount },
      Category: { relation: [{ id: expense.category }] },
      "Actual Account": { relation: [{ id: expense.accountId }] },
      Date: { date: { start: expense.date } },
    };
    expect(canEditActivityTransaction(mapTransactionPage({ id: expense.id, properties: props }), expected)).toBe(false);
    const complete = mapTransactionPage({ id: expense.id, properties: { ...props,
      Name: { title: [{ plain_text: expense.name }] },
      Account: { relation: [{ id: expense.accountId }] },
    } });
    expect(canEditActivityTransaction(complete, expected)).toBe(true);
    expect(canEditActivityTransaction({ ...complete, date: "2026-02-30" }, expected)).toBe(false);
  });
});
