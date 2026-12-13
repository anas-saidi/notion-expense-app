import type { Transaction } from "@/app/components/app-types";
import { accountKey } from "./balance-checks";

export type AccountHistorySnapshot = { month: string; transactions: Transaction[] };

export function accountHistory(rows: Transaction[], id: string, start: string, end: string) {
  const key = accountKey(id);
  const lastDay = Number(end.slice(8, 10));
  // Keep at most five comparable groups visible on a narrow phone. Each group
  // says exactly which calendar days it covers, including the partial last one.
  const weeks = Array.from({ length: Math.ceil(lastDay / 7) }, (_, index) => ({
    from: index * 7 + 1, to: Math.min((index + 1) * 7, lastDay), income: 0, spent: 0,
  }));
  const byCategory = new Map<string, number>();
  let inflow = 0, outflow = 0, count = 0, transferCount = 0;
  for (const t of rows) {
    const date = t.date?.slice(0, 10);
    if (!date || date < start || date > end || !Number.isFinite(t.amount)) continue;
    const day = Number(date.slice(8, 10));
    if (!Number.isInteger(day) || day < 1 || day > lastDay) continue;
    const amount = Math.round(t.amount * 100);
    if (amount === 0) continue;
    const type = t.type ?? "Expense";
    let sign: number;
    if (type === "Transfer") {
      sign = Number(accountKey(t.toAccountId ?? "") === key) - Number(accountKey(t.fromAccountId ?? "") === key);
    } else if ((type === "Income" || type === "Expense") && accountKey(t.accountId ?? "") === key) {
      sign = type === "Income" ? 1 : -1;
    } else continue;
    if (!sign) continue;
    count++;
    const movement = sign * amount;
    if (movement > 0) inflow += movement;
    else outflow -= movement;
    const week = weeks[Math.floor((day - 1) / 7)];
    if (type === "Income") week.income += amount;
    else if (type === "Expense") {
      week.spent += amount;
      if (t.category && amount > 0) {
        const category = accountKey(t.category);
        byCategory.set(category, (byCategory.get(category) ?? 0) + amount);
      }
    } else transferCount++;
  }
  return {
    count, transferCount, inflow: inflow / 100, outflow: outflow / 100, net: (inflow - outflow) / 100,
    weeks: weeks.map(({ from, to, income, spent }) => ({
      label: from === to ? String(from) : `${from}–${to}`,
      income: income / 100, spent: spent / 100,
    })),
    categories: Array.from(byCategory, ([category, amount]) => ({ category, total: amount / 100 })).sort((a, b) => b.total - a.total),
  };
}
