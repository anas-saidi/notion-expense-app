"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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
import { accountHistory, type AccountHistorySnapshot } from "@/lib/account-history";
import { fetchApiJson, getFinancialReadRevision } from "@/lib/app-data";
import { accountKey } from "@/lib/balance-checks";

const CHART_HEIGHT = 164;
type Data = { key: string; transactions?: Transaction[]; failed?: true };
const shortNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function AccountHistory({ account, month: selectedMonth, onMonthChange, categories, snapshot, active, refreshing }: {
  account: Account; month: string; onMonthChange: (month: string) => void; categories: Category[];
  snapshot?: AccountHistorySnapshot | null; active: boolean; refreshing: boolean;
}) {
  const now = currentMonth();
  const month = selectedMonth > now ? now : selectedMonth;
  const [retry, setRetry] = useState(0);
  const [results, setResults] = useState<Data[]>([]);
  const headingId = useId();
  const { start, end: monthEnd } = monthBounds(`${month}-01`);
  const end = month === now ? today() : monthEnd;
  const url = `/api/transactions?start=${start}&end=${end}&account=${encodeURIComponent(account.id)}`;
  const key = `${url}:${getFinancialReadRevision()}:${retry}`;
  const loadedRows = snapshot?.month === month ? snapshot.transactions : undefined;
  const current = results.find(entry => entry.key === key);
  useEffect(() => {
    if (!active || loadedRows || current) return;
    let subscribed = true;
    const save = (entry: Data) => {
      if (subscribed) setResults(previous => [entry, ...previous.filter(other => other.key !== key)].slice(0, 5));
    };
    // Keep one shared read in flight even if the tab is briefly left and reopened.
    // History must not silently retry a slow request while the person waits.
    void fetchApiJson<{ transactions: Transaction[] }>(url, 0).then(data => {
      if (!Array.isArray(data.transactions)) throw new Error("History unavailable");
      save({ key, transactions: data.transactions });
    }).catch(() => save({ key, failed: true }));
    return () => { subscribed = false; };
  }, [active, current, key, loadedRows, url]);

  const rows = loadedRows ?? current?.transactions;
  const history = useMemo(() => rows ? accountHistory(rows, account.id, start, end) : null,
    [rows, account.id, start, end]);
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
    {!rows && !current?.failed ? <SkeletonRegion label="Loading account history"><Skeleton style={{ height: CHART_HEIGHT, borderRadius: 12 }} /></SkeletonRegion>
      : !rows && current?.failed ? <Banner role="alert" tone="danger" compact action={<Button variant="quiet" size="compact" onClick={() => setRetry(n => n + 1)}>Retry</Button>}>Couldn’t load account history for {label}.</Banner>
      : !history?.count ? <EmptyState>No account activity in {label}.</EmptyState>
      : <>
        {history.weeks.some(week => week.income !== 0 || week.spent !== 0) ? <figure className="account-history-chart" aria-labelledby={`${headingId}-cash-flow`}>
          <figcaption id={`${headingId}-cash-flow`}>Income vs. spending <span>by week · MAD</span></figcaption>
          <ul className="account-history-legend" aria-label="Chart series">
            <li><span className="account-history-income-key" aria-hidden="true" />Income</li>
            <li><span className="account-history-spending-key" aria-hidden="true" />Spending</li>
          </ul>
          {/* Do not measure a responsive chart while its tab is hidden. The loaded rows stay mounted. */}
          {active && <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <BarChart data={history.weeks} margin={{ top: 6, right: 6, left: 0, bottom: 2 }} barGap={4} accessibilityLayer>
              <CartesianGrid strokeDasharray="3 4" stroke="var(--border2)" vertical={false} strokeOpacity={0.55} />
              <XAxis dataKey="label" interval={0} height={25}
                tick={{ fontSize: 11, fill: "var(--text2)" }} tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis width={43} tickCount={4} domain={[(minimum: number) => Math.min(0, minimum), (maximum: number) => Math.max(0, maximum)]}
                tickFormatter={value => shortNumber.format(value)} tick={{ fontSize: 11, fill: "var(--text2)" }}
                tickLine={false} axisLine={false} tickMargin={5} />
              <Tooltip formatter={value => `${fmt(Number(value))} MAD`} labelFormatter={days => `Days ${days} of ${label}`}
                cursor={{ fill: "var(--track)", opacity: 0.45 }}
                contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-control)", fontSize: 12, color: "var(--text2)" }} />
              <Bar dataKey="income" name="Income" fill="var(--success)" radius={3} maxBarSize={26} isAnimationActive={false} />
              <Bar dataKey="spent" name="Spending" fill="var(--text2)" radius={3} maxBarSize={26} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>}
        </figure> : <p className="account-history-note">No income or spending in {label}.</p>}
        {history.transferCount > 0 && <p className="account-history-note">Transfers are included in the totals below, not the chart.</p>}
        {refreshing && loadedRows && <span className="sr-only" role="status">Showing the latest loaded month while refreshing.</span>}
        <dl className="account-history-totals" aria-label={`Money movement in ${label}`}>
          <div><dt>Money in</dt><dd><Money value={history.inflow} /></dd></div>
          <div><dt>Money out</dt><dd><Money value={history.outflow} /></dd></div>
          <div><dt>Net movement</dt><dd>{history.net > 0 ? "+" : ""}<Money value={history.net} /></dd></div>
        </dl>
        {top.length > 0 && <section className="account-history-categories" aria-labelledby={`${headingId}-categories`}>
          <h3 id={`${headingId}-categories`} className="account-section-heading">Top spending categories</h3>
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
