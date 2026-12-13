"use client";

import { useEffect, useRef } from "react";
import { Money } from "./Money";
import { BUDGET_SCOPE_LABELS } from "./app-utils";
import type { Account, BudgetScope, Category, MonthlySummary } from "./app-types";
import { savedPlanReceipt, type PlanReceipt } from "./month-plan-receipt";
import { BottomSheet } from "./ui/BottomSheet";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import "./month-plan-receipt.css";

type PlanSpending = Pick<MonthlySummary, "totalAssigned" | "totalSpent">;

export function MonthPlanReceipt({ receipt, spending, onDone, onReview, title: heading = "Plan saved" }: { receipt: PlanReceipt; spending?: PlanSpending; onDone: () => void; onReview?: () => void; title?: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const [year, month] = receipt.month.split("-").map(Number);
  const label = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
  const showOwners = Object.values(receipt.wallets).filter(amount => amount > 0).length > 1;
  const top = receipt.items.slice(0, 4);
  const remaining = receipt.items.slice(4);
  return <section className="plan-receipt-confirmation">
    <header className="plan-receipt-heading">
      <h2 ref={title} tabIndex={-1}>{heading}</h2>
    </header>
    <div className="plan-receipt-printer">
      <div className="plan-receipt-slot" aria-hidden="true" />
      <div className="plan-receipt-feed">
        <article className="plan-receipt-paper" aria-label={`${label} saved plan`}>
          <header><h3>{label}</h3></header>
          <dl className="plan-receipt-lines">
            {top.map(item => <div key={item.id}><dt>{item.name}</dt><dd><Money value={item.amount} /></dd></div>)}
            {remaining.length > 0 && <div><dt>{remaining.length} other {remaining.length === 1 ? "category" : "categories"}</dt><dd><Money value={remaining.reduce((sum, item) => sum + item.amount, 0)} /></dd></div>}
          </dl>
          {spending ? <dl className="plan-receipt-lines plan-receipt-total" aria-label="Spending against the plan">
            <div><dt>Assigned</dt><dd><Money value={spending.totalAssigned ?? 0} currency /></dd></div>
            <div><dt>Spent</dt><dd><Money value={spending.totalSpent} currency /></dd></div>
          </dl> : <div className="plan-receipt-total"><span>Total planned</span><strong><Money value={receipt.total} currency /></strong></div>}
          {showOwners && <dl className="plan-receipt-lines plan-receipt-wallets">
            {(["joint", "anas", "salma"] as BudgetScope[]).filter(scope => receipt.wallets[scope] > 0).map(scope => <div key={scope}><dt>{BUDGET_SCOPE_LABELS[scope]}</dt><dd><Money value={receipt.wallets[scope]} /></dd></div>)}
          </dl>}
          {receipt.contributions && <section className="plan-receipt-contributions" aria-label="Agreed contributions">
            <h4>Agreed contributions</h4>
            <dl className="plan-receipt-lines">
              {(["anas", "salma"] as const).map(partner => <div key={partner}><dt>{BUDGET_SCOPE_LABELS[partner]}</dt><dd><Money value={receipt.contributions![partner]} /></dd></div>)}
            </dl>
          </section>}
        </article>
      </div>
    </div>
    {receipt.warning && <Banner role="alert" tone="warning" compact>{receipt.warning}</Banner>}
    <div className="plan-receipt-actions">
      <Button variant="primary" block onClick={onDone}>Done</Button>
      {onReview && <Button variant="quiet" block onClick={onReview}>{receipt.warning ? "Back to plan to set contributions" : "Back to plan"}</Button>}
    </div>
  </section>;
}

/** A saved month's receipt, rebuilt from what is planned in it. */
export function SavedPlanReceiptSheet({ month, scope, summary, spending, categories, accounts, onClose }: { month: string; scope: BudgetScope; summary: MonthlySummary; spending?: PlanSpending; categories: Category[]; accounts: Account[]; onClose: () => void }) {
  const label = new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(`${month}-01T00:00:00`));
  return <BottomSheet open onClose={onClose} label={`${label} plan receipt`} size="standard" lockBackground={scope === "joint"} desktopViewportCentered contentStyle={{ overflow: "auto" }}>
    <MonthPlanReceipt title={`${label} plan`} receipt={savedPlanReceipt(month, summary, categories, accounts, scope)} spending={spending} onDone={onClose} />
  </BottomSheet>;
}
