import type { CouplePlanOverview } from "./couple-hero-model";
import { CardHeader, CardHeaderAction } from "./ui/CardHeader";
import { Button } from "./ui/Button";
import "./screen-components.css";
import "./joined-home-composition.css";
import { ActivityRowsSkeleton } from "./ui/Skeleton";
import { EmptyState } from "./ui/EmptyState";
import { isValidElement, useMemo, type CSSProperties, type ReactNode } from "react";
import type { Account, BudgetScope, Category, MonthlySummary, PendingItem, Transaction } from "./app-types";
import { WalletCardSwitcher, type ContribStatus } from "./WalletCardSwitcher";
import { CategoryIcon } from "./ui/CategoryIcon";
import { BanknoteIcon, ChevronRightIcon, TransferIcon } from "./ui/icons";
import { TransactionRow } from "./ui/TransactionRow";
import { Fact, Summary, joinClauses } from "./ui/Summary";
import { BUDGET_SCOPE_LABELS, fmt, fmtDate, shiftDate, today, categoryMatchesScope } from "./app-utils";
import { isSavingsCategory } from "./wallet-utils";
import { displayedOverspend } from "./category-status";
import { runningLowCategories } from "./category-runway";
import { DesktopMonthBudget, DesktopTopSpending } from "./DesktopHomeOverview";

type HomeScreenProps = {
  contributions?: ReactNode;
  billsSection?: ReactNode;
  accountCard?: ReactNode;
  balanceChecks?: ReactNode;
  /** Balance checks waiting for review; they lead the summary sentence. */
  balanceReviews?: { key: string; account: Account; counted: number }[];
  onReviewBalance?: (account: Account) => void;
  /** A savings account holding less than its categories promise (personal views only). */
  savingsGap?: { account: Account; gap: number; source?: Account; onFix: () => void };
  /** Each partner's share still to put into Joined this month (opens Contributions). */
  /** Opens Contributions on the partner whose figure was tapped. */
  onOpenContributions: (partner?: "anas" | "salma") => void;
  contributionLeft?: { partner: "anas" | "salma"; left: number }[];
  categories: Category[];
  monthlyLoading?: boolean;
  summaryReadOnly?: boolean;
  monthlyError?: boolean;
  spendingSummary?: MonthlySummary;
  spendingLoading?: boolean;
  spendingError?: boolean;
  secondaryLoading?: boolean;
  planningReady?: boolean;
  planningMonth?: string;
  onOpenPlan: () => void;
  onOpenReceipt?: () => void;
  onOpenHistory?: () => void;
  onClickTransaction?: (txn: Transaction) => void;
  savedOverview?: CouplePlanOverview | null;
  jointShortfallAmount?: number;
  contribStatus?: ContribStatus | null;
  monthlySummary: MonthlySummary;
  categoryAvailableByScope: Record<BudgetScope, number>;
  balanceByScope?: Record<BudgetScope, number>;
  readyToAssignByScope: Record<BudgetScope, number>;
  budgetScope: BudgetScope;
  /** Who is signed in: Couple's hero is their own contribution, so the summary names only the partner's. */
  personalScope?: Exclude<BudgetScope, "joint">;
  homeMonth: string;
  onHomeMonthChange: (month: string) => void;
  planningRemaining?: Record<BudgetScope, number>;
  jointPlanNeedsContributions?: boolean;
  plannedScopes?: Record<"joint" | "anas" | "salma", boolean>;
  transactions?: Transaction[];
  budgetTransactions?: Transaction[];
  pendingItems?: PendingItem[];
  jointUnassigned?: number;
  /** Assign unassigned money (opens Rebalance, the same place Budget's banner goes). */
  onOpenAssign?: () => void;
  onOpenJointFunding?: () => void;
  /** Bumped on each save: the jar winks once. */
  savedWink?: number;
  /** Money just moved: the jar plays a comet once. */
  moneyMoved?: { kind: "comet"; id: number } | null;
  refreshStale?: { onRetry: () => void } | null;
};


export function HomeScreen({
  savedWink,
  moneyMoved,
  refreshStale,
  contributions,
  billsSection,
  accountCard,
  balanceChecks,
  balanceReviews = [],
  onReviewBalance,
  savingsGap,
  contributionLeft = [],
  onOpenContributions,
  categories,
  monthlyLoading = false,
  summaryReadOnly = false,
  monthlyError = false,
  secondaryLoading = false,
  planningReady = true,
  planningMonth,
  onOpenPlan,
  onOpenReceipt,
  onOpenHistory,
  onClickTransaction,
  savedOverview,
  jointShortfallAmount,
  contribStatus,
  monthlySummary,
  spendingSummary = monthlySummary,
  spendingLoading = monthlyLoading,
  spendingError = monthlyError,
  categoryAvailableByScope,
  balanceByScope,
  personalScope,
  readyToAssignByScope,
  budgetScope,
  homeMonth,
  onHomeMonthChange,
  plannedScopes,
  planningRemaining,
  jointPlanNeedsContributions,
  transactions,
  budgetTransactions,
  pendingItems,
  jointUnassigned,
  onOpenAssign,
  onOpenJointFunding,
}: HomeScreenProps) {

  const isCurrentMonth = homeMonth === today().slice(0, 7);

  const visibleCategories = useMemo(
    () => categories.filter(cat => categoryMatchesScope(cat, budgetScope)),
    [categories, budgetScope]
  );

  const overspentCategories = useMemo(
    () => isCurrentMonth ? visibleCategories.filter((cat) => !isSavingsCategory(cat) && displayedOverspend(-(cat.available ?? 0)) > 0) : [],
    [visibleCategories, isCurrentMonth],
  );
  const overspentInCategories = displayedOverspend(overspentCategories.reduce((sum, cat) => sum - (cat.available ?? 0), 0));

  const upcomingBills = useMemo(() => {
    if (!pendingItems?.length) return [];
    const todayStr = today();
    const limit = shiftDate(todayStr, 7);
    return pendingItems
      .filter(p => p.date && p.date >= todayStr && p.date <= limit)
      .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  }, [pendingItems]);

  const recentTxns = useMemo(() => (transactions ?? [])
    .filter(t => !(t.type === "Transfer" && !t.fromAccountId && !t.toAccountId))
    .slice(0, 5), [transactions]);
  // 5: one heading per day instead of repeating the date on every row
  const recentDays = useMemo(() => {
    const groups: { label: string; txns: Transaction[] }[] = [];
    const todayStr = today();
    const yesterdayStr = shiftDate(todayStr, -1);
    for (const txn of recentTxns) {
      const label = !txn.date ? "Undated" : txn.date === todayStr ? "Today" : txn.date === yesterdayStr ? "Yesterday" : fmtDate(txn.date);
      const last = groups[groups.length - 1];
      if (last?.label === label) last.txns.push(txn);
      else groups.push({ label, txns: [txn] });
    }
    return groups;
  }, [recentTxns]);

  const runningLow = useMemo(() => isCurrentMonth && !monthlyLoading && !monthlyError
    ? runningLowCategories(visibleCategories, budgetTransactions ?? [], today())
    : [], [isCurrentMonth, monthlyLoading, monthlyError, visibleCategories, budgetTransactions]);
  const firstLow = runningLow[0];

  const readyToAssign = readyToAssignByScope[budgetScope] ?? 0;
  // Same figure Budget calls unassigned. Waits for the month: until advances load, Joint's money owed back to
  // partners isn't subtracted yet, and a personal wallet's Joint due isn't kept back.
  const unassigned = budgetScope === "joint" ? jointUnassigned ?? 0 : readyToAssign;
  const showUnassignedPrompt = !monthlyLoading && !monthlySummary.contributionError && !firstLow && isCurrentMonth && Math.round(unassigned) > 0;

  // Month-end planning alert: show 2 days before month end until plan is locked
  const { daysUntilMonthEnd, nextMonthLabel: planningNextMonthLabel } = useMemo(() => {
    if (!isCurrentMonth) return { daysUntilMonthEnd: 99, nextMonthLabel: "" };
    const [y, m] = homeMonth.split("-").map(Number);
    const lastDay = new Date(y, m, 0); // last day of month m
    const todayDate = new Date(today());
    const diff = Math.round((lastDay.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));
    const nextMonth = new Date(y, m, 1);
    return {
      daysUntilMonthEnd: diff,
      nextMonthLabel: new Intl.DateTimeFormat("en", { month: "long" }).format(nextMonth),
    };
  }, [homeMonth, isCurrentMonth]);

  const planningCurrentMonth = planningMonth === today().slice(0, 7);
  const planningLabel = planningMonth
    ? new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(`${planningMonth}-01T12:00:00`))
    : planningNextMonthLabel;
  const allScopesPlanned = plannedScopes
    ? Object.values(plannedScopes).every(Boolean)
    : false;
  const plannedCount = plannedScopes
    ? Object.values(plannedScopes).filter(Boolean).length
    : 0;
  const showMonthEndAlert = !firstLow && (!secondaryLoading || (budgetScope !== "joint" && planningReady)) && !monthlyLoading && !monthlyError && planningReady && isCurrentMonth && (planningCurrentMonth || daysUntilMonthEnd <= 2) && !allScopesPlanned;
  const jointFuturePlan = budgetScope === "joint" && !planningCurrentMonth;
  const planningRemainingAmount = planningRemaining?.[budgetScope] ?? (jointFuturePlan ? 0 : readyToAssign);
  const planningAmount = jointFuturePlan ? Math.floor(planningRemainingAmount) : Math.round(planningRemainingAmount);
  const showPlanningPrompt = showMonthEndAlert && planningAmount > 0;

  // ponytail: first three facts in priority order; Budget still lists every running-low category.
  const summaryClauses = budgetScope === "joint" ? [] : [
    savingsGap && <span key="savings-gap"><Fact>{savingsGap.account.label}</Fact> is <Fact tone="danger" onClick={savingsGap.onFix} label={savingsGap.source ? `Move money from ${savingsGap.source.label} to ${savingsGap.account.label}` : `Review ${savingsGap.account.label}`}>{fmt(savingsGap.gap)} short</Fact></span>,
    // A count that matches needs nothing from you, so only counts to review or that differ are listed.
    ...balanceReviews.filter(({ account, counted }) => account.balance == null || Math.abs(counted - account.balance) >= 0.01).map(({ key, account, counted }) => {
      const off = account.balance == null ? null : Math.abs(counted - account.balance);
      const review = onReviewBalance && (() => onReviewBalance(account));
      const reviewLabel = `Review balance check for ${account.label}`;
      return <span key={key}><Fact>{account.label}</Fact>{off == null ? <> has a <Fact tone="warning" onClick={review} label={reviewLabel}>count to review</Fact></> : off < 0.01 ? <> <Fact tone="success" onClick={review} label={reviewLabel}>matches</Fact> your count</> : <> is <Fact tone="warning" onClick={review} label={reviewLabel}>{fmt(Math.max(1, Math.round(off)))} off</Fact></>}</span>;
    }),
    // Couple shows both partners' due amounts in its contribution controls.
    ...(!monthlyLoading && !monthlyError && !monthlySummary.contributionError ? contributionLeft : []).map(({ partner, left }) => {
      const name = partner === "anas" ? "Anas" : "Salma";
      // Beyond the agreement is an advance Couple owes back; it reads as extra, not as a row of its own.
      return left > 0
        ? <span key={`left-${partner}`}><Fact>{name}</Fact> has <Fact tone="danger" onClick={() => onOpenContributions(partner)} label={`Open monthly contributions: ${name} has ${fmt(left)} MAD left to put in`}>{fmt(left)} due</Fact></span>
        : <span key={`left-${partner}`}><Fact>{name}</Fact> put in <Fact tone="success" onClick={() => onOpenContributions(partner)} label={`Open monthly contributions: ${name} put in ${fmt(-left)} MAD beyond the agreement`}>{fmt(-left)} extra</Fact></span>;
    }),
    // Below zero is money already wrong, so it comes before what's about to run out. Opens Rebalance to cover it.
    overspentCategories.length > 0 && (overspentCategories.length === 1
      ? <span key="overspent"><Fact>{overspentCategories[0].name}</Fact> is <Fact tone="danger" onClick={onOpenAssign} label={`Rebalance to cover ${overspentCategories[0].name}`}>{fmt(overspentInCategories)} overspent</Fact></span>
      : <span key="overspent"><Fact>{overspentCategories.length} categories</Fact> are <Fact tone="danger" onClick={onOpenAssign} label="Rebalance to cover overspent categories">{fmt(overspentInCategories)} overspent</Fact></span>),
    firstLow && (runningLow.length === 1
      ? <span key="low"><Fact>{firstLow.category.name}</Fact> <Fact tone={firstLow.daysCovered < 1 ? "danger" : "warning"} onClick={onOpenAssign} label={`Rebalance ${firstLow.category.name}`}>runs out {firstLow.daysCovered < 1 ? "today" : `in about ${Math.round(firstLow.daysCovered)} days`}</Fact></span>
      : <span key="low"><Fact>{runningLow.length} categories</Fact> are <Fact tone="warning" onClick={onOpenAssign} label="Rebalance running low categories">running low</Fact></span>),
    showPlanningPrompt && (jointFuturePlan
      ? <span key="plan"><Fact>{planningLabel}</Fact> could use up to <Fact onClick={onOpenPlan} label={`${fmt(planningAmount)} MAD for ${planningLabel}. Open the monthly plan`}>{fmt(planningAmount)} MAD</Fact>{jointPlanNeedsContributions ? " with new contributions" : ""}</span>
      : <span key="plan"><Fact onClick={onOpenPlan} label={`Plan ${planningLabel}`}>{fmt(planningAmount)}</Fact> is unplanned for <Fact>{planningLabel}</Fact></span>),
    showUnassignedPrompt && !showMonthEndAlert && <span key="unassigned"><Fact onClick={onOpenAssign} label="Assign unassigned money">{fmt(Math.round(unassigned))}</Fact> is <Fact>unassigned</Fact></span>,
    showMonthEndAlert && !showPlanningPrompt && <span key="month-end">{plannedCount > 0
      ? <><Fact onClick={onOpenPlan} label={`Resume planning ${planningLabel}`}>{plannedCount} of 3 budgets</Fact> are ready for <Fact>{planningLabel}</Fact></>
      : <><Fact>{planningLabel}</Fact> <Fact onClick={onOpenPlan} label={`Plan ${planningLabel}`}>isn&rsquo;t planned</Fact> yet</>}</span>,
  ].filter(Boolean).slice(0, 3);
  // A calm day in a personal scope: the cash, quietly (the hero is Left to spend, not the balance).
  // Couple skips it: the joint account's cash isn't the pool, so it only appears when a bill needs it.
  const cash = budgetScope !== "joint" ? balanceByScope?.[budgetScope] : undefined;
  if (summaryClauses.length === 0 && cash != null && !monthlyLoading) {
    summaryClauses.push(<span key="cash"><Fact>{fmt(Math.round(cash))}</Fact> in your accounts</span>);
  }

  // Don't repeat the same number in the supporting line when the summary already
  // shows the actionable warning. Keep the supporting warning if higher priorities
  // pushed the action out of the three visible summary facts.
  const hasVisibleOverspendAction = !!onOpenAssign && summaryClauses.some(clause => isValidElement(clause) && clause.key === "overspent");

  return (
    <div id="panel-home" data-wallet={budgetScope} className="screen-layout" role="tabpanel" aria-labelledby="tab-home">

      {/* Zone 1: Hero */}
      <div className="home-overview-grid">
      <div className="home-balance-panel screen-overview">
      <div style={walletSwitcherWrapStyle}>
        <WalletCardSwitcher
          value={budgetScope}
          monthlyLoading={monthlyLoading}
          monthlyError={monthlyError}
          monthlySummary={monthlySummary}
          spendingSummary={spendingSummary}
          spendingLoading={spendingLoading}
          spendingError={spendingError}
          categoryAvailableByScope={categoryAvailableByScope}
          balanceByScope={balanceByScope}
          personalScope={personalScope}
          contribStatus={contribStatus}
          savedOverview={savedOverview}
          categories={categories}
          overspent={hasVisibleOverspendAction ? 0 : overspentInCategories}
          balanceDetail={budgetScope === "joint" && !monthlyLoading && !contribStatus ? null : contributions}
          jointShortfall={jointShortfallAmount && onOpenJointFunding ? { amount: jointShortfallAmount, onReview: onOpenJointFunding } : undefined}
          summary={summaryClauses.length > 0 ? <Summary readOnly={summaryReadOnly}>{joinClauses(summaryClauses)}.</Summary> : null}
          feedback={balanceChecks}
          winkId={savedWink}
          onOpenPartner={onOpenContributions}
          onOpenPlan={budgetScope === "joint" ? onOpenReceipt : undefined}
          once={moneyMoved}
          stale={refreshStale}
        />
      </div>
      {accountCard}
      </div>
      <div className="home-budget-context">
      <DesktopMonthBudget scope={budgetScope} categories={categories} summary={spendingSummary} month={homeMonth} loading={spendingLoading} error={spendingError} showPlanAction={!monthlyLoading && !monthlyError && !showPlanningPrompt && !showMonthEndAlert} onOpenPlan={onOpenPlan} onOpenReceipt={onOpenReceipt} />
      {(showPlanningPrompt || showMonthEndAlert) && <Button variant="quiet" size="compact" className="desktop-planning-action" disabled={!!monthlySummary.contributionError} onClick={onOpenPlan}>{plannedCount > 0 ? "Resume" : "Plan"} {planningLabel} <ChevronRightIcon size={16} aria-hidden="true" style={{ verticalAlign: "middle" }} /></Button>}
      </div>
      </div>
      <div className="home-desktop-panels">
      <div className="home-bills-panel">
      {billsSection}

      {/* Zone 2.5: Upcoming bills strip */}
      {upcomingBills.length > 0 && (
        <section aria-label="Upcoming bills" style={upcomingWrapStyle}>
          <div style={sectionHeaderStyle}>
            <span className="section-label" style={sectionLabelStyle}>Due in the next 7 days</span>
          </div>
          <div className="home-scroll-rail" style={cardsRailStyle}>
            {upcomingBills.map(bill => {
              const isImminent = bill.date === today() || bill.date === shiftDate(today(), 1);
              return (
                <div key={bill.id} style={billCardStyle(isImminent)}>
                  <span style={billNameStyle}>{bill.name}</span>
                  {bill.amount != null && (
                    <span style={billAmountStyle}>{fmt(bill.amount)}</span>
                  )}
                  <span style={billDateStyle}>
                    {bill.date ? fmtDate(bill.date) : "No date"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      </div>
      <div className="home-content screen-nav-clearance" style={contentStyle}>

        {/* Zone 6: Recent transactions */}
        <section aria-label="Recent activity">
            <CardHeader className="home-section-hdr home-recent-header" title="Recent activity" titleClassName="section-label" titleStyle={sectionLabelStyle} style={sectionHeaderStyle}
              action={onOpenHistory ? <CardHeaderAction onClick={onOpenHistory} aria-label="View all transactions">All activity</CardHeaderAction> : undefined} />
            {secondaryLoading && recentTxns.length === 0 ? <ActivityRowsSkeleton label="Loading recent activity" /> : recentTxns.length === 0 ? <EmptyState align="start">No recent activity.</EmptyState> : recentDays.map((day) => (
            <div key={day.label} role="group" aria-label={day.label} className="home-activity-day">
            <span style={recentDayLabelStyle}>{day.label}</span>
            <div className="home-txn-list row-list" style={recentListStyle}>
              {day.txns.map((txn) => {
                const cat      = categories.find(c => c.id === txn.category);
                const fromCat  = categories.find(c => c.id === txn.fromCategoryId);
                const toCat    = categories.find(c => c.id === txn.toCategoryId);
                const isIncome   = txn.type === "Income";
                const isTransfer = txn.type === "Transfer";
                const amountPrefix = isIncome ? "+" : isTransfer ? "↔" : "−";
                const amountTone = isIncome ? "income" : isTransfer ? "transfer" : "expense";
                return (
                  <TransactionRow
                    key={txn.id}
                    className="home-txn-row"
                    title={isTransfer && (fromCat || toCat) ? `${fromCat?.name ?? "—"} → ${toCat?.name ?? "—"}` : txn.name}
                    subtitle={!isTransfer ? cat?.name : undefined}
                    amount={txn.amount}
                    tone={amountTone}
                    prefix={amountPrefix}
                    icon={isIncome ? <BanknoteIcon size={16} /> : isTransfer ? <TransferIcon size={16} /> : <CategoryIcon icon={cat?.icon ?? null} categoryName={cat?.name} size={22} />}
                    onClick={onClickTransaction ? () => onClickTransaction(txn) : undefined}
                  />
                );
              })}
            </div>
            </div>
            ))}
          </section>

      </div>
      <DesktopTopSpending summary={spendingSummary} categories={categories} loading={spendingLoading} error={spendingError} />
      </div>
    </div>
  );
}

/* ─── Styles ──────────────────────────────────────────────────── */

const walletSwitcherWrapStyle: CSSProperties = {
  paddingTop: 0,
  paddingBottom: 0,
};

const contentStyle: CSSProperties = {
  display: "grid",
  gap: 24,
  minWidth: 0,
};

/* Section header */

const sectionHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  marginBottom: 8,
};

const sectionLabelStyle: CSSProperties = {
  fontSize: 13,
  lineHeight: "16px",
  fontWeight: 600,
  color: "var(--muted)",
};

const cardsRailStyle: CSSProperties = {
  display: "flex",
  gap: 8,
  overflowX: "auto",
  padding: "4px 4px 8px",
};

/* Ready to assign row */




/* Upcoming bills strip */

const upcomingWrapStyle: CSSProperties = {
  marginBottom: 16,
};

// A small card (Foundations card recipe), not a chip; imminent bills keep a faint warning fill.
const billCardStyle = (isImminent: boolean): CSSProperties => ({
  flex: "0 0 104px",
  borderRadius: "var(--radius-card)",
  background: isImminent ? "color-mix(in srgb, var(--warning) 7%, var(--surface))" : "var(--surface)",
  boxShadow: "var(--elevation-card)",
  padding: 12,
  display: "flex",
  flexDirection: "column",
  gap: 4,
});

const billNameStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: "var(--text2)",
  lineHeight: 1.2,
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
};

const billAmountStyle: CSSProperties = {
  fontFamily: "var(--font-body)",
  fontSize: 12,
  fontWeight: 500,
  color: "var(--text2)",
  lineHeight: 1,
};

const billDateStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 400,
  color: "var(--muted)",
  lineHeight: 1,
};

/* Recent transactions */

const recentDayLabelStyle: CSSProperties = { fontSize: 12, lineHeight: "16px", fontWeight: 600, color: "var(--muted)" };

const recentListStyle: CSSProperties = {
  display: "grid",
  gap: 0,
};
