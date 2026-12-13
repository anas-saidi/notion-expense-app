"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Account, Category, Transaction } from "./app-types";
import { currentMonth, fmt, monthBounds, today } from "./app-utils";
import { MonthPicker } from "./DatePicker";
import "./finance-detail.css";
import { Money } from "./Money";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { CategoryIcon } from "./ui/CategoryIcon";
import { EmptyState } from "./ui/EmptyState";
import { Skeleton, SkeletonRegion } from "./ui/Skeleton";
import { accountHistory } from "@/lib/account-history";
import { accountKey } from "@/lib/balance-checks";

const CHART_HEIGHT = 164;
type Data = { key: string; transactions?: Transaction[]; failed?: true };
const shortNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function AccountHistory({ account, month: selectedMonth, onMonthChange, categories }: { account: Account; month: string; onMonthChange: (month: string) => void; categories: Category[] }) {
  const now = currentMonth();
  const month = selectedMonth > now ? now : selectedMonth;
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Data | null>(null);
  const fillId = useId().replace(/:/g, "");
  const { start, end: monthEnd } = monthBounds(`${month}-01`);
  const end = month === now ? today() : monthEnd;
  const key = `${account.id}:${start}:${end}:${retry}`;
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/transactions?start=${start}&end=${end}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("History unavailable");
        const data = await response.json();
        if (!Array.isArray(data.transactions)) throw new Error("History unavailable");
        if (!controller.signal.aborted) setResult({ key, transactions: data.transactions });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, failed: true });
      });
    return () => controller.abort();
  }, [key, start, end]);

  const current = result?.key === key ? result : null;
  const balance = month === now ? account.balance : null;
  const history = useMemo(() => current?.transactions
    ? accountHistory(current.transactions, account.id, start, end, balance)
    : null, [current, account.id, start, end, balance]);
  const source = balance == null ? "Net movement" : "Recorded balance";
  const label = new Date(`${start}T12:00:00`).toLocaleDateString("en", { month: "long", year: "numeric" });
  const categoryNames = new Map(categories.map(category => [accountKey(category.id), category]));
  const top = (history?.categories ?? []).flatMap(row => {
    const category = categoryNames.get(row.category);
    return category ? [{ category, total: row.total }] : [];
  }).slice(0, 5);

  return <div className="account-history">
    <div className="account-history-heading">
      <h3 className="account-section-heading">Account history</h3>
      <MonthPicker value={month} max={now} variant="text" align="right" aria-label="History month"
        onChange={event => { if (event.target.value) onMonthChange(event.target.value); }} />
    </div>
    {!current ? <SkeletonRegion label="Loading account history"><Skeleton style={{ height: CHART_HEIGHT, borderRadius: 12 }} /></SkeletonRegion>
      : current.failed ? <Banner role="alert" tone="danger" compact action={<Button variant="quiet" size="compact" onClick={() => setRetry(n => n + 1)}>Retry</Button>}>Couldn’t load account history for {label}.</Banner>
      : !history?.count ? <EmptyState>No account activity in {label}.</EmptyState>
      : <>
        <figure className="account-history-chart" aria-label={`${source} for ${label}`}>
          <figcaption>{source} (MAD)</figcaption>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <AreaChart data={history.points} margin={{ top: 8, right: 12, left: 4, bottom: 2 }} accessibilityLayer>
              <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--select-color)" stopOpacity={0.17} />
                <stop offset="100%" stopColor="var(--select-color)" stopOpacity={0.025} />
              </linearGradient></defs>
              <CartesianGrid strokeDasharray="3 4" stroke="var(--border2)" vertical={false} strokeOpacity={0.55} />
              <XAxis dataKey="day" type="number" domain={[0, history.lastDay]} ticks={history.ticks} interval={0} height={25}
                tick={{ fontSize: 12, fill: "var(--muted)" }} tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis type="number" width={54} tickCount={5} tickFormatter={value => shortNumber.format(value)}
                tick={{ fontSize: 12, fill: "var(--muted)" }} tickLine={false} axisLine={false} tickMargin={6} />
              <Tooltip formatter={value => [`${fmt(Number(value))} MAD`, source]}
                labelFormatter={day => Number(day) === 0 ? "Start of period" : new Date(`${month}-${String(day).padStart(2, "0")}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-control)", fontSize: 12, color: "var(--text2)" }} />
              <Area type="stepAfter" dataKey="amount" stroke="var(--select-color)" strokeWidth={2} fill={`url(#${fillId})`} dot={false}
                isAnimationActive={false} activeDot={{ r: 4, fill: "var(--select-color)" }} />
            </AreaChart>
          </ResponsiveContainer>
        </figure>
        <dl className="account-history-totals" aria-label={`Money movement in ${label}`}>
          <div><dt>Money in</dt><dd><Money value={history.inflow} /></dd></div>
          <div><dt>Money out</dt><dd><Money value={history.outflow} /></dd></div>
          <div><dt>Net movement</dt><dd>{history.net > 0 ? "+" : ""}<Money value={history.net} /></dd></div>
        </dl>
        {top.length > 0 && <section className="account-history-categories" aria-labelledby={`${fillId}-categories`}>
          <h3 id={`${fillId}-categories`} className="account-section-heading">Top spending categories</h3>
          <ul>{top.map(({ category, total }) => <li key={category.id}>
            <CategoryIcon icon={category.icon} categoryName={category.name} size={22} />
            <div className="account-history-category">
              <div className="account-history-category-line"><span>{category.name}</span><Money value={total} /></div>
              <div className="account-history-bar" aria-hidden="true"><span style={{ width: `${total / top[0].total * 100}%` }} /></div>
            </div>
          </li>)}</ul>
        </section>}
      </>}
  </div>;
}
