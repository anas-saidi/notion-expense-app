"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmt } from "./app-utils";
import type { accountHistory } from "@/lib/account-history";

const shortNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export default function AccountHistoryChart({ weeks, label, height }: {
  weeks: ReturnType<typeof accountHistory>["weeks"]; label: string; height: number;
}) {
  return <ResponsiveContainer width="100%" height={height}>
    <BarChart data={weeks} margin={{ top: 6, right: 6, left: 0, bottom: 2 }} barGap={4} accessibilityLayer>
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
  </ResponsiveContainer>;
}
