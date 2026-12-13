import type { Transaction } from "../app/components/app-types";
import { isCalendarDate } from "./bills";
import { normalizeId } from "./savings-funding";

/** Only complete, ordinary ledger rows can hand off to the existing editor. */
export function canEditActivityTransaction(
  row: Transaction | null | undefined,
  source: { accountId: string } | { categoryId: string },
): row is Transaction {
  if (!row || (row.type !== "Expense" && row.type !== "Income") ||
      !row.id || !row.name?.trim() || !Number.isFinite(row.amount) || row.amount <= 0 ||
      !isCalendarDate(row.date) || !row.accountId || (row.type === "Expense" && !row.category) ||
      row.savingsFundingOperation || row.contributionRepaymentId) return false;

  return "accountId" in source
    ? normalizeId(row.accountId) === normalizeId(source.accountId)
    : normalizeId(row.category) === normalizeId(source.categoryId);
}
