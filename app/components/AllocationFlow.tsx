"use client";
import { WalletScopeAvatar } from "./ui/WalletScopeSwitch";
import { SheetCloseButton } from "./ui/SheetCloseButton";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Money, Currency } from "./Money";
import { CategoryIcon } from "./ui/CategoryIcon";
import { Workspace } from "./ui/Workspace";
import { Button } from "./ui/Button";
import { ScreenChip } from "./ui/ScreenChip";
import { SheetHeader } from "./ui/SheetLayout";
import { SavingCover, guardClose, useBlockingSave } from "./ui/SavingCover";
import "./allocation-workspace.css";
import "./sheet-components.css";
import { Banner } from "./ui/Banner";
import { EmptyState } from "./ui/EmptyState";
import { SteppedAmountSlider } from "./ui/SteppedAmountSlider";
import type { BudgetScope, MonthlyPlanningSnapshot, PlanningAllocationItem } from "./app-types";
import { fmt } from "./app-utils";

export type BudgetGroupKey = "household" | "wife" | "husband" | "savings" | string;

export type AllocationGroup = {
  key: BudgetGroupKey;
  label: string;
  items: PlanningAllocationItem[];
  onChange: (items: PlanningAllocationItem[]) => void;
};

type AllocationFlowProps = {
  open: boolean;
  selectedMonth: string;
  onCancel: () => void;
  onComplete?: () => void;
  groups: AllocationGroup[];
  onSave?: (payload: { month: string; budgetItems: PlanningAllocationItem[]; savingsItems: PlanningAllocationItem[]; snapshot: MonthlyPlanningSnapshot }) => Promise<void>;
  // extension props (used by RebalanceSheet and other wrappers)
  /** The money being placed: category allocations plus unassigned money in this scope. */
  poolOverride: number;
  poolLabel?: string;
  saveButtonLabel?: string;
  /** A single move already shown with its amount, source and destination. */
  reviewedMove?: boolean;
  /** An editor with no material draft changes cannot open confirmation. */
  hasChanges?: boolean;
  readOnly?: boolean;
  readOnlyBanner?: ReactNode;
  flowPreview?: ReactNode;
  confirmation?: { title: string; detail: ReactNode };
  unassignedLabel?: string;
  /** Hide the category pills, amount and slider (e.g. while Suggest moves is open): one way to move money at a time. */
  editorHidden?: boolean;
  title?: string;
  /** Replaces the balanced mark when the pool balances but the scope is still short outside it (savings, advances). */
  balancedNote?: ReactNode;
  metaLabel?: string;
  rebalanceMode?: boolean;
  /** Read-only budget context; also identifies the shared save feedback. */
  jarScope?: BudgetScope;
};

/** Matches the desktop breakpoint, for the parts that differ in structure (not just style). */
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 900px)");
    const sync = () => setWide(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return wide;
}

export function AllocationFlow({
  open,
  selectedMonth,
  onCancel,
  onComplete,
  groups,
  onSave,
  poolOverride,
  poolLabel = "Available",
  saveButtonLabel = "Save",
  reviewedMove = false,
  hasChanges = true,
  readOnly = false,
  readOnlyBanner,
  flowPreview,
  confirmation,
  unassignedLabel = "Unassigned",
  editorHidden = false,
  title = "Rebalance",
  balancedNote,
  metaLabel = "Last month",
  rebalanceMode = false,
  jarScope,
}: AllocationFlowProps) {
  const wide = useWide();
  const [rowDrafts, setRowDrafts] = useState<Record<string, string>>({});
  // Spent-floor per category, snapshotted on first activation.
  // Must NOT be recomputed from activeItem.amount after edits — that shifts the
  // range input's `min` mid-drag and causes a runaway feedback loop.
  const spentFloorRef = useRef<Record<string, number>>({});
  const [activeGroup, setActiveGroup] = useState<BudgetGroupKey>(groups[0]?.key ?? "household");
  const [activeCategoryId, setActiveCategoryId] = useState<string>(groups[0]?.items[0]?.categoryId ?? "");
  // Apply blocks the whole workspace until the writes settle (design.md, Saving).
  const blockingSave = useBlockingSave();
  const [saveError, setSaveError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [draftValue, setDraftValue] = useState<string | null>(null);
  // Reset active item only when the set of group keys changes (not on every amount update)
  const groupKeysSignal = useMemo(() => groups.map((g) => g.key).join(","), [groups]);
  useEffect(() => {
    setActiveGroup(groups[0]?.key ?? "household");
    setActiveCategoryId(groups[0]?.items[0]?.categoryId ?? "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMonth, groupKeysSignal]);

  // Reset interaction tracking when sheet closes; also clear floor snapshots
  // so they're re-computed fresh if the sheet re-opens with new data.
  useEffect(() => {
    if (!open) {
      setDraftValue(null);
      setConfirming(false);
      spentFloorRef.current = {};
    }
  }, [open]);

  // Discard any in-progress draft when the active category changes.
  useEffect(() => { setDraftValue(null); setConfirming(false); }, [activeCategoryId]);

  const availablePool = poolOverride;

  const active = groups.find((g) => g.key === activeGroup) ?? groups[0];
  const activeIndex = Math.max(0, active.items.findIndex((item) => item.categoryId === activeCategoryId));
  const activeItem = active.items[activeIndex] ?? active.items[0] ?? null;
  const allBudgetItems = useMemo(() => groups.reduce((acc, g) => acc.concat(g.items.filter((it) => g.key !== "savings")), [] as PlanningAllocationItem[]), [groups]);
  const savingsItems = useMemo(() => groups.find((g) => g.key === "savings")?.items ?? [], [groups]);
  const assignedBudget = useMemo(() => allBudgetItems.reduce((sum, item) => sum + item.amount, 0), [allBudgetItems]);
  const assignedSavings = useMemo(() => savingsItems.reduce((sum, item) => sum + item.amount, 0), [savingsItems]);
  const leftToAssign = availablePool - assignedBudget - assignedSavings;
  const snapshot: MonthlyPlanningSnapshot = { availablePool, assignedHousehold: assignedBudget, assignedSavings, leftToAssign };

  const totalCategories = allBudgetItems.length + savingsItems.length;
  const isBalanced = availablePool > 0 && leftToAssign === 0;
  const isOver = availablePool > 0 && leftToAssign < 0;
  const canSave =
    totalCategories > 0 &&
    typeof onSave === "function" &&
    hasChanges && !readOnly;

  // Stable spent floor — snapshot on first access, never recompute from the
  // mutable activeItem.amount. Without this, dragging the slider increases
  // `amount`, which increases `rangeMin`, which shifts the native input's `min`
  // mid-drag, triggering another onChange → runaway feedback loop.
  const getSpentFloor = (item: PlanningAllocationItem): number => {
    if (spentFloorRef.current[item.categoryId] === undefined) {
      spentFloorRef.current[item.categoryId] = Math.max(
        0,
        item.amount - (item.available ?? item.amount),
      );
    }
    return spentFloorRef.current[item.categoryId];
  };

  // Range math
  const rangeMin = activeItem ? getSpentFloor(activeItem) : 0;
  const rangeMax = activeItem ? Math.max(rangeMin, activeItem.amount + Math.max(0, leftToAssign)) : 0;
  const updateItemAmount = (target: PlanningAllocationItem, nextAmount: number) => {
    if (readOnly) return;
    setConfirming(false);
    const minAmount = getSpentFloor(target);
    const maxAmount = Math.max(minAmount, target.amount + Math.max(0, leftToAssign));
    const clampedAmount = Math.min(maxAmount, Math.max(minAmount, Math.round(nextAmount)));
    active.onChange(active.items.map((item) => (item.categoryId === target.categoryId ? { ...item, amount: clampedAmount } : item)));
  };
  const updateActiveAmount = (nextAmount: number) => { if (activeItem) updateItemAmount(activeItem, nextAmount); };
  // Close, Cancel, Escape and the backdrop do nothing while Apply's writes run.
  const close = guardClose(blockingSave.saving, onCancel);

  const savePlan = async () => {
    if (!canSave || !onSave) return;
    setSaveError("");
    try {
      await blockingSave.run(() => onSave({ month: selectedMonth, budgetItems: allBudgetItems, savingsItems, snapshot }));
    } catch (error: unknown) {
      setSaveError(error instanceof Error ? error.message : "Could not save plan");
      return;
    }
    onComplete?.();
    onCancel();
  };

  const headerEl = (
        <SheetHeader style={sheetHeaderStyle}>
          <h2 style={sheetTitleStyle}>{title}</h2>
          <SheetCloseButton className="sheet-close-end" onClick={close} aria-label={`Close ${title.toLowerCase()}`} />
        </SheetHeader>
  );
  const balanceEl = (
    <section className="ws-balance" aria-label="Allocation pool">
      <div className="ws-context">
        <WalletScopeAvatar scope={jarScope ?? "joint"} />
        <span className="ws-context-amount" data-danger={isOver || undefined}>
          <span>{readOnly ? poolLabel : isOver ? "Over-assigned" : unassignedLabel}</span>
          <span className="ws-context-value"><Money value={readOnly ? availablePool : Math.abs(Math.round(leftToAssign))} currency /></span>
        </span>
      </div>
      {isBalanced && balancedNote}
    </section>
  );
  const editorEls = (<>
        {!editorHidden && <section className="planning-studio" aria-label="Budget allocation" style={studioStyle}>
          <div className="planning-scroll-rail planning-category-rail" role="tablist" style={categoryRailStyle} aria-label={`${active.label} categories`}>
            {active.items.map((item) => {
              const isActive = item.categoryId === activeItem?.categoryId;
              // Rebalancing: each category's live available, so you can see where money is without tapping.
              // The active one is already the big number below.
              const showAmount = rebalanceMode && !isActive && Math.round(item.amount) !== 0;
              return (
                <ScreenChip
                  key={item.categoryId}
                  mode="tab"
                  selected={isActive}
                  onClick={() => setActiveCategoryId(item.categoryId)}
                  icon={<CategoryIcon icon={item.icon} categoryName={item.name} size={16} />}
                  badge={showAmount ? (item.amount < 0 ? <span style={negativeBadgeStyle}>{fmt(Math.round(item.amount))}</span> : fmt(Math.round(item.amount))) : undefined}
                  badgeTone="metric"
                  ariaLabel={showAmount ? `${item.name}, ${fmt(Math.round(item.amount))} MAD available` : item.name}
                  style={categoryChipLayoutStyle}
                >
                  {item.name}
                </ScreenChip>
              );
            })}
          </div>

          {!activeItem && <EmptyState minHeight={220}>No {active.label} categories.</EmptyState>}
        </section>}

        {activeItem && !editorHidden && (
          <div className="planning-editor" style={editorStyle}>
            <div key={activeItem.categoryId} className="ws-amount-canvas">
              <label className="ws-amount-editor">
                <span style={srOnlyStyle}>Planned amount for {activeItem.name}</span>
                {/* The currency follows the number on its baseline (design.md, Typography). */}
                {draftValue === null && <span aria-hidden="true" className="ws-amount-display">
                  <span className="ws-amount-digits" data-danger={isOver || undefined}>{formatCounter(activeItem.amount)}</span>
                  <Currency />
                </span>}
                <input
                  className="ws-amount-input"
                  type="text"
                  inputMode="decimal"
                  readOnly={readOnly}
                  value={draftValue ?? String(activeItem.amount)}
                  onFocus={() => setDraftValue(String(activeItem.amount))}
                  onChange={(event) => setDraftValue(event.target.value)}
                  onBlur={() => {
                    if (draftValue !== null) {
                      updateActiveAmount(parseFloat(draftValue.replace(/[^0-9.]/g, "")) || 0);
                      setDraftValue(null);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      updateActiveAmount(parseFloat((draftValue ?? "").replace(/[^0-9.]/g, "")) || 0);
                      setDraftValue(null);
                      event.currentTarget.blur();
                    } else if (event.key === "Escape") {
                      // Escape cancels the draft only; the workspace stays open.
                      event.preventDefault();
                      setDraftValue(null);
                      event.currentTarget.blur();
                    }
                  }}
                  aria-label={`Planned amount for ${activeItem.name}`}
                  data-overlay={draftValue === null || undefined}
                  data-danger={isOver || undefined}
                />
              </label>
              {!readOnly && <SteppedAmountSlider min={rangeMin} max={rangeMax} value={activeItem.amount} onChange={updateActiveAmount} label={`Adjust planned amount for ${activeItem.name}`} />}
              <div style={metaRowStyle}>
                <span>{metaLabel} <Money value={activeItem.lastMonthSpent ?? 0} /></span>
                <span>Spent <Money value={activeItem.spent ?? getSpentFloor(activeItem)} /></span>
              </div>
            </div>
          </div>
        )}
  </>);
  const footerEl = (<>
      {activeItem && !readOnly && (!editorHidden || reviewedMove) && (
        <div className="sheet-footer sheet-inset" aria-label="Budget control" style={slimBarPanelStyle}>
          {saveError && <Banner role="alert" tone="danger" compact>{saveError}</Banner>}
          {(confirming || confirmation) && (
            <Banner
              tone="neutral"
              role="status"
              compact
              title={confirmation?.title ?? "Apply this rebalance?"}
              action={confirming ? <Button variant="secondary" size="compact" onClick={() => setConfirming(false)}>Back</Button> : undefined}
            >
              {confirmation?.detail ?? (isBalanced ? "All available money stays assigned." : <><Money value={Math.abs(Math.round(leftToAssign))} currency /> will remain unassigned.</>)}
            </Banner>
          )}
          <Button variant="primary" block className="ws-apply" onClick={() => confirming || reviewedMove ? savePlan() : setConfirming(true)} disabled={!canSave}>
            {confirming ? "Confirm" : saveButtonLabel}
          </Button>
        </div>
      )}
  </>);

  // Rebalance is a big operation: a full-screen workspace, not a sheet (design.md, Light).
  // Desktop: every category of the group as a row with its amount typed inline (faster than a slider with a mouse).
  const commitRow = (item: PlanningAllocationItem) => {
    const draft = rowDrafts[item.categoryId];
    if (draft === undefined) return;
    updateItemAmount(item, parseFloat(draft.replace(/[^0-9.]/g, "")) || 0);
    setRowDrafts(drafts => { const next = { ...drafts }; delete next[item.categoryId]; return next; });
  };
  const rowsEl = !editorHidden && (
    <section className="ws-rows" aria-label={`${active.label} categories`}>
      {active.items.map(item => {
        const isActive = item.categoryId === activeItem?.categoryId;
        return <div key={item.categoryId} className="ws-row" data-active={isActive || undefined} onClick={() => setActiveCategoryId(item.categoryId)}>
          <CategoryIcon icon={item.icon} categoryName={item.name} size={24} />
          <span className="ws-row-name">{item.name}</span>
          <span className="ws-row-meta">{metaLabel} <Money value={item.lastMonthSpent ?? 0} /></span>
          <input
            className="field-input ws-row-input"
            type="text"
            inputMode="decimal"
            readOnly={readOnly}
            aria-label={`Planned amount for ${item.name}`}
            value={rowDrafts[item.categoryId] ?? fmt(Math.round(item.amount))}
            onFocus={event => { const input = event.target; setActiveCategoryId(item.categoryId); setRowDrafts(drafts => ({ ...drafts, [item.categoryId]: String(Math.round(item.amount)) })); requestAnimationFrame(() => input.select()); }}
            onChange={event => { const value = event.target.value; setRowDrafts(drafts => ({ ...drafts, [item.categoryId]: value })); }}
            onBlur={() => commitRow(item)}
            onKeyDown={event => {
              if (event.key === "Enter") { commitRow(item); event.currentTarget.blur(); }
              else if (event.key === "Escape") { event.preventDefault(); setRowDrafts(drafts => { const next = { ...drafts }; delete next[item.categoryId]; return next; }); event.currentTarget.blur(); }
            }}
          />
        </div>;
      })}
      {active.items.length === 0 && <EmptyState minHeight={220}>No {active.label} categories.</EmptyState>}
      {/* The slider belongs to the selected row, so it sits under the list, not in the footer. */}
      {activeItem && !readOnly && <div className="ws-row-slider">
        <span className="ws-row-slider-label">Adjust {activeItem.name}</span>
        <SteppedAmountSlider min={rangeMin} max={rangeMax} value={activeItem.amount} onChange={updateActiveAmount} label={`Adjust planned amount for ${activeItem.name}`} />
      </div>}
    </section>
  );
  return (
    <Workspace open={open} onClose={close} label={title} compact>
      <div className="ws-alloc" data-wide={wide || undefined}>
        <div className="ws-head">
          {headerEl}
          {balanceEl}
        </div>
        <div className="ws-main">
      {readOnlyBanner}
      {flowPreview}
          {wide ? rowsEl : editorEls}
        </div>
        <div className="ws-footer">
          {wide && <Button variant="secondary" className="ws-cancel" onClick={close}>Cancel</Button>}
          {footerEl}
        </div>
      </div>
      {/* Fills the screen so the whole app, workspace included, is inert until Apply settles. */}
      <SavingCover saving={blockingSave.saving} fill="screen" scope={jarScope} />
    </Workspace>
  );
}



/** Same digits as AnimatedCounter, without the rolling wheels. */
function formatCounter(value: number): string {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  const magnitude = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return rounded < 0 ? `−${magnitude}` : magnitude;
}

const sheetHeaderStyle: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", rowGap: 12, columnGap: 12, padding: "var(--dialog-body-padding, 16px)" };
/** Title role (design.md, Shared dialog anatomy): 20/28 semibold in --text. */
const sheetTitleStyle: CSSProperties = { margin: 0, fontSize: 20, lineHeight: "28px", fontWeight: 600, color: "var(--text)" };
const studioStyle: CSSProperties = { display: "grid", gap: 8 };
const categoryRailStyle: CSSProperties = { display: "flex", gap: 8, overflowX: "auto", padding: "0 4px 4px", alignItems: "center" };
const categoryChipLayoutStyle: CSSProperties = { maxWidth: 196 };
const negativeBadgeStyle: CSSProperties = { color: "var(--danger)" };
const editorStyle: CSSProperties = { display: "grid" };
const srOnlyStyle: CSSProperties = { position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0 };
/** Supporting figures under the amount: --muted keeps AA, no faded --text2. */
const metaRowStyle: CSSProperties = { display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 12, color: "var(--muted)", fontSize: 12, lineHeight: "16px", fontFamily: "var(--font-body)" };
const slimBarPanelStyle: CSSProperties = { display: "flex", flex: "0 0 auto", minHeight: 0, flexDirection: "column", gap: 12, padding: `12px 16px calc(16px + env(safe-area-inset-bottom, 0px))`, background: "var(--surface)", boxShadow: "none" };
