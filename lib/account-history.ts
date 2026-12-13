import type { Transaction } from "@/app/components/app-types";
import { accountKey } from "./balance-checks";

export function accountHistory(rows: Transaction[], id: string, start: string, end: string, currentBalance: number | null) {
  const key = accountKey(id);
  const lastDay = Number(end.slice(8, 10));
  const changeByDay = Array<number>(lastDay + 1).fill(0);
  const byCategory = new Map<string, number>();
  let inflow = 0, outflow = 0, count = 0;
  for (const t of rows) {
    const date = t.date?.slice(0, 10);
    if (!date || date < start || date > end || !Number.isFinite(t.amount)) continue;
    const day = Number(date.slice(8, 10));
    if (!Number.isInteger(day) || day < 1 || day > lastDay) continue;
    const amount = Math.round(t.amount * 100);
    if (amount === 0) continue;
    let sign: number;
    if (t.type === "Transfer") {
      sign = Number(accountKey(t.toAccountId ?? "") === key) - Number(accountKey(t.fromAccountId ?? "") === key);
    } else if (accountKey(t.accountId ?? "") === key) {
      sign = t.type === "Income" ? 1 : -1;
    } else continue;
    if (!sign) continue;
    count++;
    const movement = sign * amount;
    if (movement > 0) inflow += movement;
    else outflow -= movement;
    if ((!t.type || t.type === "Expense") && t.category && movement < 0) {
      const category = accountKey(t.category);
      byCategory.set(category, (byCategory.get(category) ?? 0) - movement);
    }
    changeByDay[day] += movement;
  }
  const net = inflow - outflow;
  // Only this month's path can be anchored to a known recorded balance.
  // Earlier periods show cumulative movement, never an invented opening balance.
  let value = currentBalance == null ? 0 : Math.round(currentBalance * 100) - net;
  const points = changeByDay.map((movement, day) => ({ day, amount: (value += movement) / 100 }));
  const ticks = Array.from(new Set([1, Math.ceil(lastDay / 2), lastDay]));
  return {
    count, inflow: inflow / 100, outflow: outflow / 100, net: net / 100, points, ticks, lastDay,
    categories: Array.from(byCategory, ([category, amount]) => ({ category, total: amount / 100 })).sort((a, b) => b.total - a.total),
  };
}
