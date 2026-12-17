"use client";
import { categoryIconSource } from "../../lib/category-icons";

import { useId, type CSSProperties } from "react";
import type { BudgetScope, Category } from "./app-types";
import { fmt, fmtDate } from "./app-utils";
import { MascotSignal, useOnceSignal } from "./mascot/MascotSignal";
import { runwayLabel } from "./category-runway";
import { displayedOverspend, type BudgetStatus } from "./category-status";
import type { CategoryJarState } from "./mascot/CategoryJar";
import { CategoryIcon } from "./ui/CategoryIcon";
import { Currency, Money, ratioCurrencyStyle } from "./Money";
import "./screen-components.css";
import { useScreenActive } from "./ui/KeptScreen";

/**
 * One category on the Budget tab: its artwork (fading with remaining funds),
 * the name, one quiet line only when it says something ("spent / held", the held part dimmed), and the one number.
 * Rows sit flat on a shared section surface; tapping opens the category.
 * On desktop the row becomes a table row: Budgeted and Spent columns appear (CSS).
 */
export function BudgetJarRow({ cat, status, runwayDays, planned, spent, billShort, onOpen }: {
  cat: Category;
  status: BudgetStatus;
  runwayDays?: number;
  planned: number | null;
  spent: number | null;
  /** A bill due within a week this category can't cover: a red dot on the art and its own line. */
  billShort?: { name: string; dueDate: string; short: number; paid?: number };
  onOpen: () => void;
}) {
  const { state, low, amount, level } = status;
  const shownAmount = state === "over" ? -displayedOverspend(-amount) : Math.round(amount);
  // What the category held this month: spent plus what's left (carry-over included), so "spent / held" adds up.
  const held = Math.max(0, spent ?? 0) + Math.max(0, amount);
  // A part-paid bill says so, so the short is clearly what's left to cover, not the whole bill.
  const line = billShort ? { text: `${billShort.name} due ${fmtDate(billShort.dueDate)}, ${billShort.paid ? `${fmt(Math.round(billShort.paid))} paid, ` : ""}${fmt(Math.ceil(billShort.short - 0.005))} short`, color: "var(--danger)", strong: true }
    : state === "over" ? { text: "Overspent", color: "var(--status-over)", strong: true }
    : low ? { text: runwayDays == null ? "Running low" : runwayLabel(runwayDays), color: "var(--status-low)", strong: false }
    : state === "normal" && spent != null && Math.round(spent) > 0 ? { text: `${fmt(Math.round(spent))} spent of ${fmt(Math.round(held))}`, color: "var(--text2)", strong: false, spentOnly: true }
    : null;
  const amountColor = state === "over" ? "var(--status-over)" : low ? "var(--status-low)" : state === "normal" ? "var(--text2)" : "var(--muted)";
  const balanceUnknown = spent == null && cat.available == null;
  return (
    <button type="button" onClick={onOpen} className="budget-row budget-jar-row" aria-label={`${cat.name}, ${balanceUnknown ? "balance unavailable" : `${fmt(shownAmount)} MAD`}${line ? `, ${line.text}` : spent == null ? "" : state === "empty" ? ", all spent" : state === "unfunded" ? ", not funded" : ""}`}>
      <BudgetCategoryArtwork level={level} state={state} lazyArt icon={categoryIconSource(cat.icon, cat.name)} dot={!!billShort} />
      <span style={textStyle}>
        <span style={nameStyle}>{cat.name}</span>
        {/* "X spent" repeats the desktop Spent column, so it hides there. */}
        {line && <span className={"spentOnly" in line ? "budget-row-spent-line" : undefined} style={{ ...lineStyle, color: line.color, fontWeight: line.strong ? 600 : 500 }}>{"spentOnly" in line
          ? <>{fmt(Math.round(spent ?? 0))}<span style={{ color: "var(--muted)" }}> / {fmt(Math.round(held))}</span><Currency style={ratioCurrencyStyle} /></>
          : line.text}</span>}
      </span>
      <TableCols planned={planned} spent={spent} />
      <span style={{ ...amountStyle, color: amountColor }}>{balanceUnknown ? "—" : `${shownAmount < 0 ? "−" : ""}${fmt(Math.abs(shownAmount))}`}</span>
    </button>
  );
}

/**
 * An over-budget category in a list outside the Budget tab (Reflect's over-budget sheet):
 * the same artwork, name, quiet "spent / planned" line and one number as BudgetJarRow, in the overspent state.
 */
export function OverBudgetRow({ name, icon, spent, planned, over, onOpen }: { name: string; icon: string | null; spent: number; planned: number; over: number; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="over-budget-row" aria-label={`${name}, ${fmt(over)} MAD over budget, ${fmt(Math.round(spent))} MAD spent of ${fmt(Math.round(planned))} MAD planned, view transactions`}>
      <BudgetCategoryArtwork level={0} state="over" icon={categoryIconSource(icon, name)} />
      <span style={textStyle}>
        <span style={nameStyle}>{name}</span>
        <span style={{ ...lineStyle, color: "var(--text2)", fontWeight: 500 }}>{fmt(Math.round(spent))}<span style={{ color: "var(--muted)" }}> / {fmt(Math.round(planned))}</span><Currency style={ratioCurrencyStyle} /></span>
      </span>
      <span style={{ ...amountStyle, color: "var(--status-over)" }}>−{fmt(over)}</span>
    </button>
  );
}

/** Savings artwork gains clarity as the goal fills. */
export function SavingsJarRow({ cat, scope, available, planned, spent, onOpen }: {
  cat: Category;
  scope: BudgetScope;
  available: number;
  planned: number | null;
  spent: number | null;
  onOpen: () => void;
}) {
  const saved = Math.max(0, available);
  const goal = Math.max(0, cat.goal ?? 0);
  const balanceUnknown = spent == null && cat.available == null;
  const reached = !balanceUnknown && goal > 0 && saved >= goal;
  const pct = goal > 0 ? Math.min(1, saved / goal) : 0;
  const showProgress = !balanceUnknown && scope === "anas" && goal > 0 && !reached;
  const when = goalLabel(cat.goalDate);
  // A goal that missed its date gets its own line, in the colour for money that's short.
  const pastDue = !balanceUnknown && goal > 0 && !reached && when?.past ? `Past due since ${when.label}` : null;
  // Reaching a goal bursts once on this device (per goal amount), the next time the row is seen.
  // A hidden (kept) Budget screen waits, so the burst isn't spent where nobody sees it.
  const screenActive = useScreenActive();
  const burst = useOnceSignal(`goal:${cat.id}:${Math.round(goal)}`, reached && screenActive, "burst");
  const line = balanceUnknown ? null : goal > 0
    ? reached ? "Goal reached" : `${Math.floor(pct * 100)}% of ${fmt(Math.round(goal))}${when && !when.past ? ` by ${when.label}` : ""}`
    : planned != null && Math.round(planned) > 0 ? `+${fmt(Math.round(planned))} this month`
    : spent != null && Math.round(spent) > 0 ? `${fmt(Math.round(spent))} used`
    : null;
  // Without a goal, keep funded artwork clear.
  const level = goal > 0 ? pct : saved > 0 ? 1 : 0;
  const label = `${cat.name}, savings, ${balanceUnknown ? "balance unavailable" : `${fmt(Math.round(saved))} MAD`}${line ? `, ${line}` : ""}${pastDue ? `, goal past due since ${when!.label}` : ""}`;
  return (
    <button type="button" onClick={onOpen} className={`budget-row budget-jar-row${scope === "anas" ? " savings-goal-card" : ""}`} aria-label={label}>
      <span className="savings-goal-art">
        <BudgetCategoryArtwork level={level} state={saved > 0 ? "normal" : "unfunded"} lazyArt icon={categoryIconSource(cat.icon, cat.name)} burst={burst?.kind === "burst" ? { kind: "burst", id: burst.id } : null} />
      </span>
      <span className="savings-goal-copy" style={textStyle}>
        <span className="savings-goal-title" style={nameStyle}>{cat.name}</span>
        {(line || pastDue) && <span className="savings-goal-meta">
          {showProgress && <span className="savings-goal-progress" aria-hidden="true"><span style={{ width: `${pct * 100}%` }} /></span>}
          {line && <span className={showProgress ? "savings-goal-progress-label" : undefined} style={{ ...lineStyle, color: reached ? "var(--status-good)" : "var(--savings-goal-text, var(--muted))", fontWeight: reached ? 600 : "var(--savings-goal-weight, 500)" }}>{line}</span>}
          {pastDue && <span style={{ ...lineStyle, color: "var(--danger)", fontWeight: 600 }}>{pastDue}</span>}
        </span>}
      </span>
      <TableCols planned={planned} spent={spent} />
      <span className="savings-goal-amount">
        <span className="home-account-value">{balanceUnknown ? "—" : <Money value={Math.round(saved)} currency />}</span>
        <span className="savings-table-amount" style={{ ...amountStyle, color: "var(--text2)" }}>{balanceUnknown ? "—" : fmt(Math.round(saved))}</span>
      </span>
    </button>
  );
}

/** Large, uncontained artwork. Fading never implies the row is disabled. */
function BudgetCategoryArtwork({ icon, level, state, dot = false, burst = null, lazyArt = false }: { icon: string; level: number; state: CategoryJarState; dot?: boolean; lazyArt?: boolean; burst?: { kind: "burst"; id: number } | null }) {
  const tintId = `budget-art-${useId().replace(/:/g, "")}`;
  const overspent = state === "over";
  const opacity = overspent ? 1 : 0.6 + 0.4 * Math.max(0, Math.min(1, level));
  const image = <CategoryIcon icon={icon} size={60} loading={lazyArt ? "lazy" : undefined} style={{ opacity, filter: overspent ? `url(#${tintId})` : undefined }} />;
  return <span aria-hidden="true" style={{ position: "relative", display: "inline-flex", flexShrink: 0, width: 60, height: 60 }}>
    {overspent && <svg width="0" height="0" style={{ position: "absolute" }}><defs>
      <filter id={tintId} colorInterpolationFilters="sRGB">
        <feFlood floodColor="var(--status-over)" floodOpacity="0.3" />
        <feComposite in2="SourceGraphic" operator="in" />
        <feBlend in2="SourceGraphic" mode="normal" />
      </filter>
    </defs></svg>}
    {/* The same signal language as the jars: a dot when it needs you, a burst when a goal is reached. */}
    {burst ? <MascotSignal signal={dot ? "dot" : null} tone="danger" once={burst}>{image}</MascotSignal>
      : <span className="mascot-signal" data-signal={dot ? "dot" : undefined}>
        <span className="mascot-signal-body">{image}</span>
        {dot && <span className="mascot-signal-dot" data-tone="danger" aria-hidden="true" />}
      </span>}
  </span>;
}

/** Desktop-only Budgeted / Spent cells; hidden on mobile by `.budget-col`. */
function TableCols({ planned, spent }: { planned: number | null; spent: number | null }) {
  return (
    <>
      <span className="budget-col" aria-hidden="true">{planned == null ? "—" : fmt(Math.round(planned))}</span>
      <span className="budget-col" aria-hidden="true">{spent == null ? "—" : fmt(Math.round(spent))}</span>
    </>
  );
}

/** The goal month ("Dec 2026") and whether that month has already ended. */
function goalLabel(date: string | null | undefined): { label: string; past: boolean } | null {
  if (!date || !/^\d{4}-\d{2}/.test(date)) return null;
  const [year, month] = date.split("-").map(Number);
  const label = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(new Date(year, month - 1, 1));
  return { label, past: date.slice(0, 7) < new Date().toISOString().slice(0, 7) };
}

const textStyle: CSSProperties = { display: "grid", gap: 2, flex: 1, minWidth: 0 };
const nameStyle: CSSProperties = { fontSize: 15, fontWeight: 500, color: "var(--text)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" };
/** "spent / held MAD": the shared muted mark, small and set just after the second number. */
const lineStyle: CSSProperties = { fontSize: 12, lineHeight: "16px", fontVariantNumeric: "tabular-nums" };
const amountStyle: CSSProperties = { fontSize: 15, fontWeight: 600, lineHeight: "22px", fontVariantNumeric: "tabular-nums", flexShrink: 0 };
