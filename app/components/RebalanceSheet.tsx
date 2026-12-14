"use client";
import { categoryIconSource } from "../../lib/category-icons";
import "./finance-ai.css";
import { ReallocationAssistant } from "./ReallocationAssistant";
import { rebalanceSuggestions, suggestJarCover, type DueBill } from "@/lib/suggestions";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { Account, BudgetScope, Category, MonthlySummary } from "./app-types";
import { BUDGET_SCOPE_LABELS, fmt, getCategoryScope, parseAmount, today } from "./app-utils";
import { AllocationFlow, type AllocationGroup } from "./AllocationFlow";
import { isSavingsCategory } from "./wallet-utils";
import { Fact, Summary } from "./ui/Summary";
import { CategoryIcon } from "./ui/CategoryIcon";
import { ChoicePicker } from "./ChoicePicker";
import "./jar-move.css";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import type { JointRebalanceImpact } from "../../lib/rebalance-impact";
import type { PlanningAllocationItem } from "./app-types";

type RebalanceSheetProps = {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  accounts: Account[];
  onSuccess: () => void;
  homeMonth: string;         // "YYYY-MM"
  monthlySummary: MonthlySummary;
  budgetScope: BudgetScope;
  // Unassigned money that can be pulled in on top of what's already allocated —
  // only meaningful (and only ever non-zero) for the current month.
  readyToAssignByScope?: Record<BudgetScope, number>;
  /** Unpaid bills this month, for the "Fund {bill}" prompt pill. */
  dueBills?: DueBill[];
  canSuggestJarCover?: boolean;
  /** The scope is short outside this pool (over-assigned savings, advances owed back): never call that balanced. */
  shortfall?: { amount: number; kind?: "joint" | "personal"; onOpen?: () => void };
  jointUnassigned?: number;
  estimateJointRebalance?: (releases: number[], topUp: number) => JointRebalanceImpact | null;
};

type MonthContext = "past" | "current" | "future";
type Transfer = { fromId: string; toId: string; amount: number };
type TopUp = { id: string; amount: number };
type Release = { id: string; amount: number };

function getMonthContext(homeMonth: string): MonthContext {
  const current = new Date().toISOString().slice(0, 7);
  if (homeMonth < current) return "past";
  if (homeMonth > current) return "future";
  return "current";
}

const MONTH_LABELS: Record<string, string> = {
  "01": "January", "02": "February", "03": "March", "04": "April",
  "05": "May", "06": "June", "07": "July", "08": "August",
  "09": "September", "10": "October", "11": "November", "12": "December",
};

function formatMonth(ym: string) {
  const [year, month] = ym.split("-");
  return `${MONTH_LABELS[month] ?? month} ${year}`;
}

/**
 * Greedy pairing of sources (reduced) → destinations (increased), plus any
 * destination growth that isn't covered by a reduction elsewhere. That
 * leftover is money pulled in from the unallocated pool rather than moved
 * between categories, so it's reported separately as `topUps`.
 */
export function computeRebalanceOperations(
  funded: { id: string; original: number }[],
  allocations: Record<string, number>,
): { transfers: Transfer[]; topUps: TopUp[]; releases: Release[] } {
  const sources: { id: string; rem: number }[] = [];
  const dests: { id: string; rem: number }[] = [];

  for (const { id, original } of funded) {
    const current = allocations[id] ?? original;
    const delta = current - original;
    if (delta < -0.5) sources.push({ id, rem: Math.round(-delta) });
    if (delta > 0.5) dests.push({ id, rem: Math.round(delta) });
  }

  const transfers: Transfer[] = [];
  let si = 0;
  let di = 0;
  while (si < sources.length && di < dests.length) {
    const take = Math.min(sources[si].rem, dests[di].rem);
    if (take >= 1) transfers.push({ fromId: sources[si].id, toId: dests[di].id, amount: take });
    sources[si].rem -= take;
    dests[di].rem -= take;
    if (sources[si].rem < 1) si++;
    if (dests[di].rem < 1) di++;
  }

  const topUps: TopUp[] = [];
  for (let k = di; k < dests.length; k++) {
    if (dests[k].rem >= 1) topUps.push({ id: dests[k].id, amount: Math.round(dests[k].rem) });
  }

  const releases: Release[] = [];
  for (let k = si; k < sources.length; k++) {
    if (sources[k].rem >= 1) releases.push({ id: sources[k].id, amount: Math.round(sources[k].rem) });
  }

  return { transfers, topUps, releases };
}

// ── Main component ────────────────────────────────────────────────────────────

export function RebalanceSheet({
  open,
  onClose,
  categories,
  accounts,
  onSuccess,
  homeMonth,
  monthlySummary,
  budgetScope,
  readyToAssignByScope,
  jointUnassigned = 0,
  shortfall,
  estimateJointRebalance,
  dueBills = [],
  canSuggestJarCover = false,
}: RebalanceSheetProps) {
  const monthCtx = useMemo(() => getMonthContext(homeMonth), [homeMonth]);
  const isReadOnly = monthCtx !== "current";

  const plannedByCategory = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of monthlySummary.assignedByCategory ?? []) m.set(e.categoryId, e.total);
    return m;
  }, [monthlySummary]);

  const spentByCategory = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of monthlySummary.spentByCategory ?? []) m.set(e.categoryId, e.total);
    return m;
  }, [monthlySummary]);

  const getAvailable = (c: Category): number => {
    if (monthCtx === "current") return Math.round(c.available ?? 0);
    if (monthCtx === "past") {
      const planned = plannedByCategory.get(c.id) ?? 0;
      const spent = spentByCategory.get(c.id) ?? 0;
      return Math.max(0, Math.round(planned - spent));
    }
    return Math.max(0, Math.round(plannedByCategory.get(c.id) ?? c.planned ?? 0));
  };

  // All categories (for display in rebalance — unfrozen, non-archived)
  const allItems = useMemo(
    () =>
      categories
        .map((c) => ({ id: c.id, original: getAvailable(c) }))
        .sort((a, b) => b.original - a.original),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [categories, monthCtx, plannedByCategory, spentByCategory],
  );

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const [allocations, setAllocations] = useState<Record<string, number>>({});
  const [usedSuggestion, setUsedSuggestion] = useState(false);
  const [reviewedCover, setReviewedCover] = useState<Transfer | null>(null);
  const [jarMove, setJarMove] = useState<{ fromId: string; toId: string; amount: string } | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAllocations(Object.fromEntries(allItems.map((f) => [f.id, f.original])));
    setUsedSuggestion(false);
    setReviewedCover(null);
    setJarMove(null);
    setAssistantOpen(false);
  }, [open, allItems, budgetScope]);

  // Savings is money set aside, not this month's money: it never enters the pool,
  // so a slider drag can't move an emergency fund into groceries by accident.
  const visibleItems = useMemo(() => {
    return allItems.filter((f) => {
      const cat = catById.get(f.id);
      return cat && getCategoryScope(cat, accounts) === budgetScope && !isSavingsCategory(cat);
    });
  }, [allItems, catById, accounts, budgetScope]);

  // Sum ALL visible items (including over-budget negatives) so the pool matches
  // how "left to spend" is computed on the home screen for each scope.
  const alreadyAllocatedForGroup = useMemo(
    () => visibleItems.reduce((s, f) => s + f.original, 0),
    [visibleItems],
  );

  // Money that hasn't been assigned to any category yet — only pulled in for
  // the current month, since it reflects real-time account state.
  const unallocatedForGroup = useMemo(() => {
    if (isReadOnly) return 0;
    if (budgetScope === "joint") return Math.max(0, jointUnassigned);
    return Math.max(0, readyToAssignByScope?.[budgetScope] ?? 0);
  }, [isReadOnly, budgetScope, jointUnassigned, readyToAssignByScope]);

  const poolForGroup = alreadyAllocatedForGroup + unallocatedForGroup;

  // What unpaid bills this month still need from each category: Suggest moves can't take that money.
  const billHolds = useMemo(() => {
    const holds = new Map<string, number>();
    for (const bill of dueBills) { const key = bill.categoryId.replace(/-/g, "").toLowerCase(); holds.set(key, (holds.get(key) ?? 0) + bill.amount); }
    return holds;
  }, [dueBills]);

  const moveJars = useMemo(() => visibleItems.flatMap(({ id }) => {
    const cat = catById.get(id);
    if (!cat || cat.archived || cat.snoozed || cat.available == null || !Number.isFinite(cat.available)) return [];
    const reserved = billHolds.get(id.replace(/-/g, "").toLowerCase()) ?? 0;
    return [{ id, name: cat.name, available: cat.available, reserved,
      free: Math.max(0, Math.floor(cat.available - Math.ceil(reserved))),
      icon: categoryIconSource(cat.icon, cat.name) }];
  }).sort((a, b) => a.available - b.available || a.name.localeCompare(b.name)), [visibleItems, catById, billHolds]);
  const jarCover = canSuggestJarCover && !isReadOnly ? suggestJarCover(moveJars) : null;
  const coverTarget = jarCover && catById.get(jarCover.toId);
  const coverDonor = jarCover && catById.get(jarCover.fromId);

  // ── Build AllocationFlow groups ──
  // `available = amount` keeps rangeMin = 0 so the user can reduce any category to zero.
  const groups = useMemo<AllocationGroup[]>(
    () => [
      {
        key: budgetScope,
        label: BUDGET_SCOPE_LABELS[budgetScope],
        items: visibleItems.map((f): PlanningAllocationItem => {
          const cat = catById.get(f.id)!;
          const amount = allocations[f.id] ?? f.original;
          return {
            categoryId: f.id,
            name: cat.name,
            icon: categoryIconSource(cat.icon, cat.name),
            amount,
            spent: spentByCategory.get(f.id) ?? 0,
            available: amount,      // keeps rangeMin = 0 always
            lastMonthSpent: f.original,  // shown as "Last month" → original budget
            defaultAccount: cat.defaultAccount,
          };
        }),
        onChange: (newItems) => {
          setReviewedCover(null);
          setAllocations((prev) => {
            const next = { ...prev };
            for (const item of newItems) next[item.categoryId] = item.amount;
            return next;
          });
        },
      },
    ],
    // `allocations` is included so slider amounts stay live.
    // The active-category reset effect in AllocationFlow uses `groupKeysSignal`
    // (not the `groups` reference), so it won't fire on every allocation change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [budgetScope, visibleItems, catById, allocations],
  );

  const { transfers: liveTransfers, topUps: liveTopUps, releases: liveReleases } = useMemo(
    () => computeRebalanceOperations(allItems, allocations),
    [allItems, allocations],
  );

  const hasChanges = liveReleases.length > 0 || liveTopUps.length > 0 || liveTransfers.length > 0;
  const directCover = reviewedCover && liveTransfers.length === 1 && !liveTopUps.length && !liveReleases.length &&
    liveTransfers[0].fromId === reviewedCover.fromId && liveTransfers[0].toId === reviewedCover.toId && liveTransfers[0].amount === reviewedCover.amount
    ? reviewedCover : null;
  const simpleRelease = liveReleases.length === 1 && !liveTopUps.length && !liveTransfers.length ? liveReleases[0] : null;
  const selectedSource = moveJars.find(jar => jar.id === jarMove?.fromId);
  const selectedDestination = moveJars.find(jar => jar.id === jarMove?.toId);
  const moveAmount = parseAmount(jarMove?.amount ?? "");
  const validMove = !!selectedSource && !!selectedDestination && selectedSource.id !== selectedDestination.id &&
    moveAmount != null && Number.isInteger(moveAmount) && moveAmount > 0 && moveAmount <= selectedSource.free;
  const stageJarMove = (move: Transfer) => {
    const next = Object.fromEntries(allItems.map(item => [item.id, item.original]));
    next[move.fromId] -= move.amount;
    next[move.toId] += move.amount;
    setAllocations(next);
    setUsedSuggestion(true);
    setReviewedCover(move);
    setJarMove(null);
    setAssistantOpen(false);
  };
  const openJarMove = () => {
    if (directCover) {
      setJarMove({ fromId: directCover.fromId, toId: directCover.toId, amount: String(directCover.amount) });
      return;
    }
    const releasedSource = simpleRelease && moveJars.find(jar => jar.id === simpleRelease.id);
    const target = moveJars.find(jar => jar.available < 0 && jar.id !== releasedSource?.id);
    const donor = releasedSource ?? [...moveJars].filter(jar => jar.id !== target?.id && jar.free > 0).sort((a, b) => b.free - a.free)[0];
    const limit = donor?.free ?? 0;
    const amount = Math.min(limit, simpleRelease?.amount ?? (target ? Math.ceil(-target.available) : 0));
    setJarMove({ fromId: donor?.id ?? "", toId: target?.id ?? "", amount: amount > 0 ? String(amount) : "" });
    setAssistantOpen(false);
  };
  const changeMoveDestination = (toId: string) => {
    if (!jarMove) return;
    const target = moveJars.find(jar => jar.id === toId);
    const need = target && target.available < 0 ? Math.ceil(-target.available) : 0;
    const amount = Math.min(need, selectedSource?.free ?? 0);
    setJarMove({ ...jarMove, toId, amount: amount > 0 ? String(amount) : jarMove.amount });
  };
  const coversNegative = directCover && (catById.get(directCover.toId)?.available ?? 0) < 0;
  const remainingJarGap = coversNegative && directCover ? Math.max(0, Math.ceil(-(catById.get(directCover.toId)?.available ?? 0) - directCover.amount)) : null;
  const hasJointChanges = budgetScope === "joint" && hasChanges;
  const jointImpact = useMemo(() => hasJointChanges && estimateJointRebalance
    ? estimateJointRebalance(liveReleases.map(r => r.amount), liveTopUps.reduce((sum, t) => sum + t.amount, 0))
    : null, [hasJointChanges, estimateJointRebalance, liveReleases, liveTopUps]);
  const showShort = (amount: number) => Math.ceil(amount - 0.005);
  const impactDetail = jointImpact
    ? [
        jointImpact.lessDue > 0 && `${fmt(jointImpact.lessDue)} MAD less due in contributions`,
        jointImpact.extraReserve > 0 && `${fmt(jointImpact.extraReserve)} MAD more set aside for repayments`,
        jointImpact.extraReserve < 0 && `${fmt(-jointImpact.extraReserve)} MAD less set aside for repayments`,
      ].filter(Boolean).join(" and ")
    : "";
  const confirmation = jointImpact ? {
    title: showShort(jointImpact.afterShort) > 0
      ? showShort(jointImpact.beforeShort) === showShort(jointImpact.afterShort)
        ? `Shortfall stays at ${fmt(showShort(jointImpact.afterShort))} MAD`
        : `After rebalance: ${fmt(showShort(jointImpact.afterShort))} MAD short`
      : "After rebalance: no joint shortfall",
    detail: impactDetail ? <>{fmt(jointImpact.released)} MAD comes out of jars, but there’s {impactDetail}.</>
      : liveReleases.length === 0 && liveTopUps.length === 0
        ? "Moving money between joint jars doesn’t add money to Joined."
        : "Estimate based on the current plan and contributions.",
  } : hasJointChanges ? {
    title: "Joint shortfall not estimated",
    detail: liveReleases.length > 0
      ? "Reducing joint jars can lower contributions and increase repayments. It may not reduce the shortfall."
      : "Check the joint shortfall after saving.",
  } : undefined;

  type FlowRow = { key: string; fromLabel: string; fromIcon: string | null; toLabel: string; toIcon: string | null; amount: number };

  const flowRows = useMemo<FlowRow[]>(() => {
    const rows: FlowRow[] = [];
    for (const t of liveTransfers) {
      const from = catById.get(t.fromId);
      const to = catById.get(t.toId);
      if (!from || !to) continue;
      rows.push({ key: `t-${t.fromId}-${t.toId}`, fromLabel: from.name, fromIcon: from.icon, toLabel: to.name, toIcon: to.icon, amount: t.amount });
    }
    for (const tu of liveTopUps) {
      const to = catById.get(tu.id);
      if (!to) continue;
      rows.push({ key: `u-${tu.id}`, fromLabel: "Unassigned", fromIcon: null, toLabel: to.name, toIcon: to.icon, amount: tu.amount });
    }
    for (const release of liveReleases) {
      const from = catById.get(release.id);
      if (!from) continue;
      // Joint money released from the plan lowers what partners still owe this month, so it doesn't sit as unassigned.
      rows.push({ key: `r-${release.id}`, fromLabel: from.name, fromIcon: from.icon, toLabel: budgetScope === "joint" ? "Lower contributions" : "Unassigned", toIcon: null, amount: release.amount });
    }
    return rows;
  }, [liveTransfers, liveTopUps, liveReleases, catById, budgetScope]);

  // The hero already shows what is unassigned, so the preview only lists the moves.
  const flowPreview = flowRows.length === 0 ? undefined : (
    <div style={flowWrapStyle}>
      <span style={flowHeadStyle}>Moving</span>
      <div style={flowListStyle}>
        {flowRows.slice(0, 5).map((row) => (
          <div key={row.key} style={flowRowStyle}>
            <div style={flowFromStyle}>
              {row.fromIcon && <CategoryIcon icon={row.fromIcon} size={16} style={{ flexShrink: 0 }} />}
              <span style={flowNameStyle}>{row.fromLabel}</span>
            </div>
            <span style={flowArrowStyle}><span aria-hidden="true">→ </span>{fmt(row.amount)}</span>
            <div style={flowToStyle}>
              <span style={flowNameStyle}>{row.toLabel}</span>
              {row.toIcon && <CategoryIcon icon={row.toIcon} size={16} style={{ flexShrink: 0 }} />}
            </div>
          </div>
        ))}
        {flowRows.length > 5 && (
          <span style={flowMoreStyle}>+{flowRows.length - 5} more moves</span>
        )}
      </div>
    </div>
  );

  const readOnlyBanner = isReadOnly ? (
    <Banner tone={monthCtx === "past" ? "neutral" : "info"} compact>
      {monthCtx === "past"
        ? `${formatMonth(homeMonth)} is closed — showing final balances`
        : `Rebalancing opens when ${formatMonth(homeMonth)} begins`}
    </Banner>
  ) : undefined;


  // The pool combines category allocations and unassigned money.
  const poolLabel = monthCtx === "past" ? "Leftover" : "Allocation pool";

  return (
    <AllocationFlow
      jarScope={budgetScope}
      open={open}
      selectedMonth={homeMonth}
      onCancel={onClose}
      onComplete={onSuccess}
      groups={groups}
      poolOverride={poolForGroup}
      poolLabel={poolLabel}
      title="Rebalance"
      balancedNote={shortfall && shortfall.amount >= 0.5 ? <Summary className="rebalance-short"><Fact tone="danger" onClick={shortfall.onOpen} label={`Review overall funding gap of ${fmt(Math.ceil(shortfall.amount - 0.005))} MAD`}>{shortfall.kind === "joint" ? "Joined needs" : "Budget needs"} {fmt(Math.ceil(shortfall.amount - 0.005))} MAD</Fact></Summary> : undefined}
      saveButtonLabel={directCover ? `Move ${fmt(directCover.amount)} MAD` : "Apply"}
      reviewedMove={!!directCover && !jarMove}
      hasChanges={hasChanges}
      confirmation={confirmation}
      unassignedLabel={budgetScope === "joint" && liveReleases.length > 0 ? "Unassigned in draft" : undefined}
      readOnly={isReadOnly}
      readOnlyBanner={readOnlyBanner}
      // One way to move money at a time: the prompt replaces the editor, and Use moves brings it back loaded.
      editorHidden={assistantOpen || !!jarMove || !!directCover}
      flowPreview={<>{!isReadOnly && open && <>
        {jarMove ? <section className="jar-move-fields" aria-label="Move between jars">
          <label className="jar-move-label">From jar
            <ChoicePicker aria-label="From jar" value={jarMove.fromId} onChange={event =>
              setJarMove({ ...jarMove, fromId: event.target.value })}>
              <option value="" disabled>Choose a source</option>
              {moveJars.filter(jar => jar.id !== jarMove.toId && jar.free > 0).map(jar =>
                <option key={jar.id} value={jar.id} data-icon={jar.icon ?? undefined}>{jar.name}</option>)}
            </ChoicePicker>
          </label>
          <label className="jar-move-label">To jar
            <ChoicePicker aria-label="To jar" value={jarMove.toId} onChange={event => changeMoveDestination(event.target.value)}>
              <option value="" disabled>Choose a destination</option>
              {moveJars.filter(jar => jar.id !== jarMove.fromId).map(jar =>
                <option key={jar.id} value={jar.id} data-icon={jar.icon ?? undefined}>
                  {jar.available < 0 ? `${jar.name} (needs ${fmt(Math.ceil(-jar.available))} MAD)` : jar.name}
                </option>)}
            </ChoicePicker>
          </label>
          <label className="jar-move-label">Amount (MAD)
            <input className="field-input" inputMode="numeric" value={jarMove.amount} onChange={event => setJarMove({ ...jarMove, amount: event.target.value })} />
          </label>
          {selectedSource && <span className="jar-move-hint">{fmt(selectedSource.free)} MAD available to move from {selectedSource.name}</span>}
          <Button variant="primary" block disabled={!validMove} onClick={() => {
            if (validMove && selectedSource && selectedDestination && moveAmount != null) stageJarMove({ fromId: selectedSource.id, toId: selectedDestination.id, amount: moveAmount });
          }}>Review move</Button>
          <Button variant="quiet" onClick={() => setJarMove(null)}>Cancel</Button>
        </section> : <>
          {!assistantOpen && moveJars.length > 1 && moveJars.some(jar => jar.free > 0) && (!hasChanges || simpleRelease || directCover) && (
            <Button variant="secondary" block onClick={openJarMove}>
              {directCover ? "Edit move" : simpleRelease ? "Choose a destination jar" : "Move between jars"}
            </Button>
          )}
          {!assistantOpen && !hasChanges && jarCover && coverTarget && coverDonor && (
            <Banner tone="neutral" compact title={`${coverTarget.name} needs ${fmt(jarCover.amount)} MAD`}
              action={<Button variant="secondary" size="compact" onClick={() => stageJarMove(jarCover)}>Cover {coverTarget.name}</Button>}>
              From {coverDonor.name}
            </Banner>
          )}
          {!directCover && <Button variant="quiet" size="compact" style={assistantToggleStyle} aria-expanded={assistantOpen} onClick={() => setAssistantOpen(value => !value)}>{assistantOpen ? "Edit by hand" : "Suggest moves"}</Button>}
        </>}
        {assistantOpen && <ReallocationAssistant scope={budgetScope} month={homeMonth}
          suggestions={rebalanceSuggestions({ categories: visibleItems.map(item => ({ id: item.id, name: catById.get(item.id)!.name, available: item.original })), bills: dueBills, today: today(), formatAmount: fmt })}
          categories={visibleItems.map(item => ({ id: item.id, name: catById.get(item.id)!.name, available: item.original, reserved: billHolds.get(item.id.replace(/-/g, "").toLowerCase()) ?? 0 }))}
          onUse={suggestion => {
            const next = Object.fromEntries(allItems.map(item => [item.id, item.original]));
            for (const move of suggestion.moves) { next[move.fromId] -= move.amount; next[move.toId] += move.amount; }
            setAllocations(next); setUsedSuggestion(true); setReviewedCover(null); setAssistantOpen(false);
          }} />}
        {!jarMove && directCover && remainingJarGap !== null && <p className="jar-move-hint" role="status">
          {remainingJarGap === 0 ? `This covers ${catById.get(directCover.toId)?.name}.` : `${catById.get(directCover.toId)?.name} will still need ${fmt(remainingJarGap)} MAD.`}
        </p>}
      </>}{!jarMove && flowPreview}</>}
      metaLabel="Before"
      rebalanceMode
      onSave={async () => {
        if (liveTransfers.length === 0 && liveTopUps.length === 0 && liveReleases.length === 0) return;
        if (usedSuggestion) {
          const check = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
            action: "check", scope: budgetScope, month: homeMonth,
            moves: [...liveTransfers.map(t => ({ fromId: t.fromId, toId: t.toId, amount: t.amount, reason: "Reviewed rebalance" }))],
            balances: Object.fromEntries(visibleItems.map(c => [c.id, c.original])),
            hasPoolChanges: liveTopUps.length > 0 || liveReleases.length > 0,
          }) });
          if (!check.ok) { const data = await check.json(); throw new Error(data.error || "Budget changed. Sync and try again."); }
        }
        const date = today();
        const operations = [
          ...liveTransfers.map((t) => () =>
            fetch("/api/transfer", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fromCategoryId: t.fromId,
                toCategoryId: t.toId,
                amount: t.amount,
                date,
                note: "Budget rebalance",
              }),
            }).then(async (r) => {
              if (!r.ok) {
                const d = await r.json();
                throw new Error(d.error ?? "Could not create transfer");
              }
            }),
          ),
          // Top-ups pull from the unallocated pool rather than another category.
          // "add" records just the delta as its own fund: a category can hold several
          // fund records (Monthly, Additional, Reverse), so overwriting one of them
          // with the category's net planned total double-counts or cancels out.
          ...liveTopUps.map((tu) => {
            const cat = catById.get(tu.id);
            return () => fetch("/api/monthly-planning/funds", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                month: homeMonth,
                categoryId: tu.id,
                planned: tu.amount,
                accountId: cat?.defaultAccount ?? null,
                mode: "add",
              }),
            }).then(async (r) => {
              if (!r.ok) {
                const d = await r.json();
                throw new Error(d.error ?? "Could not fund category");
              }
            });
          }),
          // A reduction with no destination goes back to the unallocated pool as a
          // reverse fund record for just that amount (same reason as top-ups above).
          ...liveReleases.map((release) => {
            const cat = catById.get(release.id);
            return () => fetch("/api/monthly-planning/funds", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                month: homeMonth,
                categoryId: release.id,
                planned: release.amount,
                accountId: cat?.defaultAccount ?? null,
                mode: "release",
              }),
            }).then(async (r) => {
              const d = await r.json().catch(() => ({}));
              if (!r.ok) throw new Error(d.error ?? "Could not release category funds");
              if (d.duesError) throw new Error(d.duesError);
            });
          }),
        ];
        try {
          // Stop on a failure instead of launching every Notion write at once.
          for (const operation of operations) await operation();
        } catch (error) {
          throw new Error(`${error instanceof Error ? error.message : "Could not apply moves."} Some changes may have saved. Close Rebalance and sync before trying again.`);
        }
      }}
    />
  );
}

// ── Flow preview styles ───────────────────────────────────────────────────────

const flowWrapStyle: CSSProperties = {
  margin: "0 0 4px",
  padding: "8px 4px",
  display: "grid",
  gap: 8,
};

const flowHeadStyle: CSSProperties = {
  fontSize: 12,
  lineHeight: "16px",
  fontWeight: 600,
  color: "var(--muted)",
};

const flowListStyle: CSSProperties = {
  display: "grid",
  gap: 8,
};

const flowRowStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr auto 1fr",
  alignItems: "center",
  gap: 8,
};

const flowFromStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  gap: 4,
  minWidth: 0,
};

const flowToStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-start",
  gap: 4,
  minWidth: 0,
};

const flowNameStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 500,
  color: "var(--text2)",
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
};

const flowArrowStyle: CSSProperties = {
  fontSize: 12,
  fontVariantNumeric: "tabular-nums",
  fontWeight: 500,
  color: "var(--muted)",
  whiteSpace: "nowrap",
  flexShrink: 0,
};

const flowMoreStyle: CSSProperties = {
  fontSize: 12,
  color: "var(--muted)",
  textAlign: "center",
};

const assistantToggleStyle: CSSProperties = { justifySelf: "start" };
