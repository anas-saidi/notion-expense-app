"use client";

import { SheetCloseButton } from "./ui/SheetCloseButton";
import { ActivityChartSkeleton, SpendingRowsSkeleton, Skeleton } from "./ui/Skeleton";
import { Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { ScreenChip } from "./ui/ScreenChip";
import { SheetFooter, SheetHeader } from "./ui/SheetLayout";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { Account, BudgetScope, Category, MonthlySummary, Transaction } from "./app-types";
import { buildMonthlyOverBudget, buildMoneyFlow, buildSpendingBreakdown, isReflectInflow, reflectAccountId, reflectPreset, UNKNOWN_ACCOUNT, type ReflectCategory, type ReflectPeriod } from "./reflect-utils";
import { fmt, fmtDate, today } from "./app-utils";
import { Money } from "./Money";
import { DatePickerTrigger } from "./DatePicker";
import { ReflectPeriodEditor } from "./ReflectPeriodSheet";
import { ReflectActivity } from "./ReflectActivity";
import { ReflectFlowChart } from "./ReflectFlowChart";
import { LiquidButton } from "./ui/LiquidGlass";
import { Tabs } from "@base-ui/react/tabs";
import { REFLECT_VIEWS, ReflectViewTabs } from "./ui/ReflectViewChips";
import { ScreenToolbar } from "./ui/ScreenLayout";
import { SCREEN_HERO_CHART_HEIGHT } from "./ui/hero-tokens";
import { ScreenHero } from "./ui/ScreenHero";
import { MASCOT_HERO_SIZE, MascotHero } from "./mascot/MascotHero";
import { GrainGlow } from "./grain/GrainGlow";
import { PALETTES } from "./grain/palettes";
import { spendingJarItems } from "./mascot/budgetJar";

import { BottomSheet } from "./ui/BottomSheet";
import { BlurScrollArea } from "./ui/ProgressiveBlur";
import { Banner } from "./ui/Banner";
import "./screen-components.css";
import { displayedOverspend } from "./category-status";
import { OverBudgetRow } from "./CategoryJarRow";
import { FilterChecklist } from "./FilterChecklist";
import { CategoryIcon } from "./ui/CategoryIcon";
import { accountIconSource } from "@/lib/category-icons";
import { Fact, Summary, joinClauses } from "./ui/Summary";
import { TransactionRow } from "./ui/TransactionRow";
import { SlidersIcon } from "./ui/icons";
import { planKeptMood } from "./light-mood";
import { scopeMonthlySummary } from "./wallet-utils";

/** While transactions load, the light shows on its own. */
const NO_JAR_ITEMS: ReturnType<typeof spendingJarItems> = [];

type Props = {
  transactions: Transaction[];
  monthlySummary: MonthlySummary | null;
  categories: Category[];
  accounts: Account[];
  budgetScope: BudgetScope;
  period: ReflectPeriod;
  onPeriodChange: (period: ReflectPeriod) => void;
  view: "spending" | "activity";
  onViewChange: (view: "spending" | "activity") => void;
  transactionsLoading: boolean;
  error: string | null;
  refreshFailed?: boolean;
  onRetryComparison?: () => void;
  onRetry: () => void;
  onAddExpense: () => void;
  onClickTransaction?: (transaction: Transaction) => void;
  onDeleteTransaction?: (id: string) => boolean | Promise<boolean>;
  /** Swipe right on an entry: write it again in the add sheet. */
  onLogAgain?: (transaction: Transaction) => void;
};
const monthName = (month: string) => new Date(`${month}-01T12:00:00`).toLocaleDateString("en", { month: "short", year: "numeric" });
const periodName = ({ start, end }: ReflectPeriod) => !start ? "All time" : start === end ? monthName(start) : `${monthName(start)} – ${monthName(end)}`;

export function ReflectScreen(props: Props) {
  const [showPeriod, setShowPeriod] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [excludedCategories, setExcludedCategories] = useState<string[]>([]);
  const [excludedAccounts, setExcludedAccounts] = useState<string[]>([]);
  const [showOverBudget, setShowOverBudget] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const currentMonth = today().slice(0, 7);
  useEffect(() => {
    const open = () => { props.onViewChange("activity"); setSearchOpen(true); };
    window.addEventListener("open-reflect-search", open);
    return () => window.removeEventListener("open-reflect-search", open);
  }, [props.onViewChange]);
  useEffect(() => { setExcludedCategories([]); setExcludedAccounts([]); setSelectedId(null); setShowOverBudget(false); }, [props.budgetScope]);
  useEffect(() => { setSelectedId(null); setShowOverBudget(false); }, [props.period.start, props.period.end]);

  const unfiltered = useMemo(() => buildSpendingBreakdown(props.transactions, props.categories, props.accounts, props.budgetScope), [props.transactions, props.categories, props.accounts, props.budgetScope]);
  const breakdown = useMemo(() => excludedCategories.length || excludedAccounts.length ? buildSpendingBreakdown(props.transactions, props.categories, props.accounts, props.budgetScope, excludedCategories, excludedAccounts) : unfiltered, [unfiltered, props.transactions, props.categories, props.accounts, props.budgetScope, excludedCategories, excludedAccounts]);
  const allRows = [...breakdown.spending, ...breakdown.inflows, ...breakdown.settled];
  const selected = allRows.find(row => row.id === selectedId);
  const categoryOptions = [...unfiltered.spending, ...unfiltered.inflows, ...unfiltered.settled].sort((a, b) => a.name.localeCompare(b.name));
  const accountIds = new Set(categoryOptions.flatMap(row => row.transactions.map(transaction => reflectAccountId(transaction, props.accounts))));
  const accountOptions = [...accountIds].map(id => ({ id, name: props.accounts.find(account => account.id === id)?.label ?? (id === UNKNOWN_ACCOUNT ? "No account" : "Archived account") }));
  const filterCount = excludedCategories.length + excludedAccounts.length;
  const jarItems = useMemo(() => spendingJarItems(breakdown.spending), [breakdown.spending]);
  const flow = useMemo(
    () => buildMoneyFlow(unfiltered.spending, props.transactions, props.categories, props.accounts, props.budgetScope, props.period, []),
    [unfiltered.spending, props.transactions, props.categories, props.accounts, props.budgetScope, props.period],
  );
  const choosePeriod = (period: ReflectPeriod) => { props.onPeriodChange(period); setShowPeriod(false); };
  const label = periodName(props.period);
  const hasData = breakdown.transactionCount > 0;
  const singleMonth = Boolean(props.period.start && props.period.start === props.period.end);
  const budgetReady = singleMonth && props.monthlySummary?.start.slice(0, 7) === props.period.start
    && props.monthlySummary?.end.slice(0, 7) === props.period.end;
  const overBudget = useMemo(() => buildMonthlyOverBudget(breakdown.spending, props.monthlySummary?.assignedByCategory ?? [], props.categories).flatMap(row => {
    const overBudget = displayedOverspend(row.overBudget);
    return overBudget > 0 ? [{ ...row, overBudget }] : [];
  }), [breakdown.spending, props.monthlySummary, props.categories]);
  const overBudgetByCategory = new Map(budgetReady && excludedAccounts.length === 0 ? overBudget.map(row => [row.id, row] as const) : []);

  const overRows = budgetReady && excludedAccounts.length === 0 ? overBudget : [];
  // The light is the mood of the period against its plan (design.md, Light): bright within plan,
  // honey when categories went over, coral when the total did. Unfiltered single months only;
  // otherwise there's no plan to judge and the light rests at its steady strength.
  const planMood = useMemo(() => {
    if (!budgetReady || filterCount > 0 || !props.monthlySummary) return null;
    const scoped = scopeMonthlySummary(props.monthlySummary, props.categories, props.accounts, props.budgetScope);
    return planKeptMood(scoped.totalAssigned, scoped.totalSpent, overRows.reduce((sum, row) => sum + row.overBudget, 0));
  }, [budgetReady, filterCount, props.monthlySummary, props.categories, props.accounts, props.budgetScope, overRows]);
  // The current month is still running, so its recap speaks in the present.
  const ongoing = singleMonth && props.period.start === currentMonth;
  const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const startsWithTop = overRows.length === 0;
  const showsTop = breakdown.spending.length > 3;
  const recap = [
    // Actionable exceptions lead; concentration and period health follow.
    overRows.length === 1 && <span key="over"><Fact>{overRows[0].name}</Fact> {ongoing ? "is" : "went"} <Fact tone="danger" onClick={() => setSelectedId(overRows[0].id)} label={`${overRows[0].name} spending`}>{fmt(overRows[0].overBudget)} over</Fact> budget</span>,
    overRows.length > 1 && <span key="over"><Fact onClick={() => setShowOverBudget(true)} label={`Review ${overRows.length} over-budget categories`}>{overRows.length} categories</Fact> {ongoing ? "are" : "went"} <Fact tone="danger">over budget</Fact></span>,
    breakdown.spending.length > 3 && <span key="top">{startsWithTop ? capitalize("top") : "top"} 3 categories account for <Fact>{Math.round(breakdown.spending.slice(0, 3).reduce((sum, row) => sum + row.share, 0) * 100)}%</Fact> of spending</span>,
    budgetReady && excludedAccounts.length === 0 && overRows.length === 0 && <span key="within">{startsWithTop && !showsTop ? "All" : "all"} categories <Fact tone="success">{ongoing ? "are within budget" : "stayed within budget"}</Fact></span>,
  ].filter(Boolean);

  const categoryRow = (row: ReflectCategory, _index: number, inflow = false) => {
    const variance = !inflow ? overBudgetByCategory.get(row.id) : undefined;
    return <li key={row.id}>
    <button type="button" onClick={() => setSelectedId(row.id)} aria-label={`${row.name}, ${inflow ? "net inflow" : "spent"} ${Math.abs(row.net)} MAD${!inflow && row.share > 0 ? `, ${(row.share * 100).toFixed(1)} percent` : ""}${variance ? `, ${variance.overBudget} MAD over budget, assigned ${variance.assigned} MAD` : ""}, view transactions`} className="reflect-category-row">
      <CategoryIcon icon={row.icon} categoryName={row.name} size={32} />
      <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 8 }}>
        <span style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ overflowWrap: "anywhere", color: "var(--text2)", fontSize: 15, fontWeight: 500 }}>{row.name}</span>
          <span style={{ flexShrink: 0, color: inflow ? "var(--action-income)" : "var(--text2)", fontSize: 15, fontWeight: 600 }}>{inflow ? "+" : ""}<OverviewMoney value={Math.abs(row.net)} /></span>
        </span>
        <span style={{ display: "flex", gap: 12, alignItems: "center" }}>
          {!inflow && row.net > 0 && <span aria-hidden="true" className="soft-bar"><span className="soft-bar-fill" data-over={variance ? "" : undefined} style={{ width: `${row.share * 100}%` }} /></span>}
          <span style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}>{row.net > 0 ? row.share * 100 < 0.5 ? "<1%" : `${Math.round(row.share * 100)}%` : `${row.transactions.length} transactions`}</span>
        </span>
        {variance && <span style={{ fontSize: 13, color: "var(--danger)" }}><OverviewMoney value={variance.overBudget} /> over budget</span>}
      </span>
    </button>
  </li>;
  };

  const periodControls = <ScreenToolbar label="Reflect period and filters" className="reflect-period-toolbar">
    <DatePickerTrigger label={label} open={showPeriod} variant="chip"
      ariaLabel={`Time period: ${label}`} onClick={() => setShowPeriod(true)} />
    {props.view === "spending" && <LiquidButton type="button" title="Filter spending" aria-label={`Filter spending${filterCount ? `, ${filterCount} exclusions` : ""}`} aria-haspopup="dialog" aria-expanded={showFilters}
      onClick={() => setShowFilters(true)} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, padding: 0, flexShrink: 0, borderRadius: "50%", border: 0, cursor: "pointer", ...(filterCount ? { background: "var(--select-wash)" } : {}), color: filterCount ? "var(--select-ink)" : "var(--text2)" }}>
      <SlidersIcon size={20} aria-hidden="true" />
    </LiquidButton>}
  </ScreenToolbar>;

  const flowTotals = flow[flow.length - 1] ?? { spent: 0, moneyIn: 0 };
  const flowDifference = Math.round((flowTotals.moneyIn - flowTotals.spent) * 100) / 100;
  const activitySummary = flowTotals.spent === 0 && flowTotals.moneyIn === 0
    ? <Summary>No money in or spending this period.</Summary>
    : flowDifference === 0 ? <Summary>Money in matched spending this period.</Summary>
    : <Summary>{flowDifference > 0 ? "Money in exceeded spending" : "Spending exceeded money in"} by <Fact><Money value={Math.abs(flowDifference)} currency /></Fact> this period.</Summary>;

  const heroVisual = props.view === "activity" ? <div className="reflect-hero-visual" data-view="activity">
    <section className="reflect-hero-chart" aria-label="Spending and money in over this period">{props.transactionsLoading
      ? <ActivityChartSkeleton />
      : <ReflectFlowChart points={flow} height={SCREEN_HERO_CHART_HEIGHT} />}</section>
  </div> : null;

  const panel = <>
    <div className="reflect-desktop-panels">
      <section className="reflect-desktop-overview screen-overview grain-stage" aria-label="Spending breakdown">
        {/* The jar's light fills the hero, as bright as the period kept to its plan (design.md, Light). */}

        <ScreenHero
          mascot={heroVisual}
          label="Spent" showMetric={props.view === "spending"} loading={props.transactionsLoading} value={props.transactionsLoading || props.error ? null : breakdown.total > 0 ? Math.max(1, Math.round(breakdown.total)) : 0}
          summary={props.transactionsLoading ? <Skeleton style={{ height: "1.4em", width: "70%" }} /> : props.error ? null : props.view === "activity" ? activitySummary : hasData && recap.length > 0 ? <Summary className="reflect-recap">{joinClauses(recap)}.</Summary> : null}
        />
        {periodControls}
      </section>
      <section className="reflect-desktop-categories screen-content" aria-label="Reflect results">
        {props.view === "spending" && !props.transactionsLoading && props.onRetryComparison && <Banner compact tone="warning" title="Budget comparison unavailable" action={<Button variant="quiet" size="compact" onClick={props.onRetryComparison}>Retry</Button>} />}
        {props.refreshFailed && <Banner tone="danger" role="alert" title="Could not refresh Reflect" action={<Button variant="quiet" size="compact" onClick={props.onRetry}>Retry</Button>}>Showing the last loaded figures for this period.</Banner>}
        {props.error ? <Banner tone="danger" role="alert" title="Could not load this period" action={<Button variant="quiet" size="compact" onClick={props.onRetry}>Retry</Button>}>Records unchanged. Refresh Reflect to retry.</Banner>
          : props.view === "activity" ? <ReflectActivity {...props} periodLabel={label} searchOpen={searchOpen} onSearchClose={() => setSearchOpen(false)}
            viewing={{ start: props.period.start || currentMonth, end: props.period.end || currentMonth }} topCategoryName={unfiltered.spending[0]?.name} />
          : props.transactionsLoading ? <SpendingRowsSkeleton />
          : !hasData ? (filterCount > 0
            ? <EmptyState variant="screen" title="No matching spending" announce action={<Button variant="quiet" size="compact" onClick={() => { setExcludedAccounts([]); setExcludedCategories([]); }}>Reset filters</Button>}>Include more categories or accounts to see the breakdown.</EmptyState>
            : <EmptyState variant="screen" title="No spending yet" action={<Button variant="quiet" size="compact" onClick={event => { event.currentTarget.focus(); props.onAddExpense(); }}>Add expense</Button>}>Choose another period or add an expense.</EmptyState>)
          : <ul aria-label="Spending by category" style={listStyle}>{breakdown.spending.map((row, index) => categoryRow(row, index))}</ul>}
      </section>
    </div>
    {!props.error && !props.transactionsLoading && props.view === "spending" && <>
      {breakdown.inflows.length > 0 && <section aria-label="Positive category inflows"><h2 style={sectionTitleStyle}>More came back than went out</h2><p style={mutedStyle}>Net inflows in these categories are separate from the spending chart.</p><ul style={listStyle}>{breakdown.inflows.map((row, index) => categoryRow(row, index, true))}</ul></section>}
      {breakdown.settled.length > 0 && <section aria-label="Fully offset categories"><h2 style={sectionTitleStyle}>Balanced out</h2><p style={mutedStyle}>Category inflows covered the spending.</p><ul style={listStyle}>{breakdown.settled.map((row, index) => categoryRow(row, index))}</ul></section>}
    </>}

  </>;

  return <div id="panel-history" className="screen-layout screen-nav-clearance" role="tabpanel" aria-labelledby="tab-history" style={{ minWidth: 0 }}>
    <Tabs.Root className="reflect-view-root" value={props.view} onValueChange={(view) => {
      if (view === "spending" || view === "activity") props.onViewChange(view);
    }}>
      <ReflectViewTabs />
      {REFLECT_VIEWS.map(([key]) => <Tabs.Panel key={key} value={key} className="reflect-view-panel" keepMounted>
        {key === props.view && panel}
      </Tabs.Panel>)}
    </Tabs.Root>

    <BottomSheet open={showOverBudget} onClose={() => setShowOverBudget(false)} label="Over-budget categories" size="compact" contentStyle={sheetContentStyle}>
      <ReflectSheetHeader title="Over-budget categories" onClose={() => setShowOverBudget(false)} />
      <BlurScrollArea style={sheetScrollStyle}>
        <ul style={listStyle}>{overRows.map(row => <li key={row.id}><OverBudgetRow name={row.name} icon={row.icon} spent={row.net} planned={row.assigned} over={row.overBudget} onOpen={() => { setShowOverBudget(false); setSelectedId(row.id); }} /></li>)}</ul>
      </BlurScrollArea>
    </BottomSheet>

    <BottomSheet open={showPeriod} onClose={() => setShowPeriod(false)} label="Time period" size="compact" detent="content" layered lockBackground draggable="handle" contentStyle={sheetContentStyle}>
      <ReflectSheetHeader title="Time period" onClose={() => setShowPeriod(false)} />
      {showPeriod && <ReflectPeriodEditor period={props.period} max={currentMonth} onApply={choosePeriod} />}
    </BottomSheet>

    <BottomSheet open={showFilters} onClose={() => setShowFilters(false)} label="Filter spending" size="standard" desktopHeight="fill" contentStyle={sheetContentStyle}>
      <ReflectSheetHeader title="Filter spending" onClose={() => setShowFilters(false)} />
      <BlurScrollArea style={sheetScrollStyle}>
        <FilterChecklist title="Categories" excluded={excludedCategories} onExcludedChange={setExcludedCategories}
          items={categoryOptions.map(row => ({ id: row.id, name: row.name, art: <CategoryIcon icon={row.icon} categoryName={row.name} size={32} />, detail: row.net > 0 ? fmt(Math.round(row.net)) : row.net < 0 ? `+${fmt(Math.round(-row.net))}` : undefined }))} />
        <FilterChecklist title="Accounts" excluded={excludedAccounts} onExcludedChange={setExcludedAccounts}
          items={accountOptions.map(row => ({ id: row.id, name: row.name, art: <CategoryIcon icon={accountIconSource(props.accounts.find(account => account.id === row.id)?.type)} categoryName={row.name} size={32} /> }))} />
      </BlurScrollArea>
      <SheetFooter><Button variant="primary" block onClick={() => setShowFilters(false)}>Done</Button></SheetFooter>
    </BottomSheet>

    <BottomSheet open={Boolean(selected)} onClose={() => setSelectedId(null)} label={selected ? `${selected.name} spending` : "Category spending"} size="standard" desktopHeight="fill" contentStyle={sheetContentStyle}>
      {selected && <><ReflectSheetHeader title={selected.name} onClose={() => setSelectedId(null)} /><BlurScrollArea style={sheetScrollStyle}><p style={{ ...mutedStyle, marginTop: 0 }}>{label}</p><div style={{ ...detailAmountStyle, margin: "8px 0" }}><Money value={Math.abs(selected.net)} currency /></div><p style={mutedStyle}>{selected.net < 0 ? "Net inflow" : "Net spending"}</p>{selected.inflow > 0 && <p style={mutedStyle}><span style={{ display: "block" }}><Money value={selected.spent} /> out</span><span style={{ display: "block" }}><Money value={selected.inflow} /> in</span></p>}<div style={{ marginTop: 24 }}>{selected.transactions.map(transaction => { const income = isReflectInflow(transaction, props.accounts); return <TransactionRow key={transaction.id} title={transaction.name || selected.name} subtitle={props.accounts.find(account => account.id === reflectAccountId(transaction, props.accounts))?.label} date={fmtDate(transaction.date)} amount={transaction.amount} tone={income ? "income" : "expense"} prefix={income ? "+" : "−"} icon={<CategoryIcon icon={selected.icon} categoryName={selected.name} size={22} />} onClick={props.onClickTransaction ? () => { setSelectedId(null); props.onClickTransaction?.(transaction); } : undefined} />; })}</div></BlurScrollArea></>}
    </BottomSheet>
  </div>;
}

/** Overview precision only; calculations and transaction details retain exact amounts. */
function OverviewMoney({ value, currency = false }: { value: number; currency?: boolean }) {
  const belowOne = value > 0 && Math.round(value) === 0;
  return <>{belowOne && "<"}<Money value={belowOne ? 1 : Math.round(value)} currency={currency} /></>;
}

/** The shared sheet header (Shared dialog anatomy): a 20/24 semibold title and the shared 44px close, 12px apart. */
function ReflectSheetHeader({ title, onClose }: { title: string; onClose: () => void }) { return <SheetHeader style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}><h2 style={{ fontSize: 20, lineHeight: "24px", fontWeight: 600, margin: 0, color: "var(--text)" }}>{title}</h2><SheetCloseButton aria-label="Close" onClick={onClose} /></SheetHeader>; }
/** A flat selected fill: Joint's --select-wash is a gradient. */
const jarFrameStyle: CSSProperties = { display: "grid", placeItems: "center", width: "100%", minHeight: MASCOT_HERO_SIZE };
const mutedStyle: CSSProperties = { fontSize: 13, color: "var(--muted)", lineHeight: 1.5 };
/** Section heading (design.md): 12px, sentence case, muted. */
const sectionTitleStyle: CSSProperties = { fontSize: 12, lineHeight: "16px", fontWeight: 500, margin: 0, padding: 0, color: "var(--muted)" };
/** The detail sheets' one owning amount (as in TransactionDetailsSheet): 32/40 semibold, tabular. */
const detailAmountStyle: CSSProperties = { fontSize: 32, lineHeight: "40px", fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "var(--text)" };
const listStyle: CSSProperties = { listStyle: "none", margin: 0, padding: 0 };
const sheetContentStyle: CSSProperties = { display: "flex", flexDirection: "column", gap: 16, padding: "var(--dialog-body-padding, 16px 20px max(20px, env(safe-area-inset-bottom)))", overflow: "hidden", boxSizing: "border-box" };
const sheetScrollStyle: CSSProperties = { flex: "1 1 auto", minHeight: 0, overflowY: "auto" };
