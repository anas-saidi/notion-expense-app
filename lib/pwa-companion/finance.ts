import { NextRequest } from "next/server";
import { GET as transactionsGET } from "@/app/api/transactions/route";
import { GET as categoriesGET } from "@/app/api/categories/route";
import { GET as accountsGET } from "@/app/api/accounts/route";
import { billToday } from "@/lib/bills";
import { buildSpendingBreakdown, isReflectInflow } from "@/app/components/reflect-utils";
import type { Account, Category, Transaction } from "@/app/components/app-types";

/** Portable chart contract. Values are signed so refunds on a day are visible. */
export type ChartWidget = {
  version: 2;
  title: string;
  unit: string;
  total: number;
  bars: { label: string; value: number }[];
  path: string;
  updatedAt: string;
};

export function shiftDate(day: string, days: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function weekDays(today: string) {
  const offset = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => shiftDate(today, index - offset));
}

export function weeklySpending(transactions: Transaction[], categories: Category[], accounts: Account[], today: string, updatedAt: string) {
  const days = weekDays(today);
  const week = transactions.filter(t => t.date.slice(0, 10) >= days[0] && t.date.slice(0, 10) <= today);
  const breakdown = buildSpendingBreakdown(week, categories, accounts, "joint");
  const amounts = new Map<string, number>();
  // Same positive-net categories and signed entries as Reflect's spending series.
  for (const row of breakdown.spending) {
    for (const entry of row.transactions) {
      const value = isReflectInflow(entry, accounts) ? -Math.abs(entry.amount) : entry.amount;
      const day = entry.date.slice(0, 10);
      amounts.set(day, (amounts.get(day) ?? 0) + Math.round(value * 100));
    }
  }
  const widget: ChartWidget = {
    version: 2, title: "Spent this week", unit: "MAD", total: breakdown.total,
    bars: days.map((day, index) => ({ label: ["M", "T", "W", "T", "F", "S", "S"][index], value: (amounts.get(day) ?? 0) / 100 })),
    path: "/companion/spending", updatedAt,
  };
  return { widget, breakdown };
}

export async function loadWeeklySpending(origin: string, now = new Date()) {
  const today = billToday(now);
  const start = weekDays(today)[0];
  const request = (path: string) => new NextRequest(new URL(path, origin));
  const responses = await Promise.all([
    transactionsGET(request(`/api/transactions?start=${start}&end=${today}`)),
    categoriesGET(request("/api/categories?includeSnoozed=true&includeArchived=true")),
    accountsGET(request("/api/accounts")),
  ]);
  if (responses.some(response => !response.ok)) throw new Error("Weekly spending unavailable");
  const [{ transactions }, { categories }, { accounts }] = await Promise.all(responses.map(response => response.json()));
  return weeklySpending(transactions, categories, accounts, today, now.toISOString());
}
