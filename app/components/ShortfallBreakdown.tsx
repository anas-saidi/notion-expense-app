"use client";
import { useEffect, useState } from "react";
import { ContributionAgreementEditor } from "./ContributionDetails";
import { guardClose, SavingCover } from "./ui/SavingCover";
import type { JoinedShortfallDraft } from "@/lib/joined-shortfall-fix";
import type { ShortfallPart } from "./app-utils";
import { fmt } from "./app-utils";
import { BottomSheet } from "./ui/BottomSheet";
import { SheetBody, SheetHeader } from "./ui/SheetLayout";
import { SheetCloseButton } from "./ui/SheetCloseButton";
import { ChevronDownIcon } from "./ui/icons";
import { Banner } from "./ui/Banner";
import { EmptyState } from "./ui/EmptyState";
import { Skeleton, SkeletonRegion } from "./ui/Skeleton";
import { Button } from "./ui/Button";
import { Money } from "./Money";
import { JoinedAllocationCut } from "./JoinedAllocationCut";
import type { AllocationCutPreview } from "@/lib/joined-allocation-cut";
import "./shortfall-sheet.css";
import "./finance-detail.css";

type CutState = { key: string; preview?: AllocationCutPreview; reason?: string };
const cutMessages: Record<string, string> = {
  "no-agreement": "Confirm this month’s contributions before reducing an allocation here.",
  "plan-in-progress": "Finish the pending funding change first.",
  unavailable: "Allocation changes are temporarily unavailable. Nothing changed.",
  refresh: "The budget changed or couldn’t be verified. Refresh and try again.",
  error: "Couldn’t check allocations. Nothing changed.",
};

export type ShortfallFix = { label: string; kind?: "contributions" | "transfer" | "jars" | "rebalance"; onClick: () => void };
const jointLabels: Record<string, string> = {
  "Joint jars hold": "Assigned to joint jars",
  "Joined has": "In Joined",
  "Contributions still to come": "Expected contributions",
  "Kept for advances owed back": "Reserved for repayments",
};

/** A live coverage exception, not a spending total or next month's plan. */
export function ShortfallBreakdown({ open, onClose, month, amount, joint, parts, fixes, restoreFocusTo, funding, allocationGap, onAllocationSaved, onRefreshFunding, onRefreshAllocationBudget }: {
  open: boolean; onClose: () => void; month: string; amount: number; joint: boolean;
  parts: ShortfallPart[]; fixes: ShortfallFix[]; restoreFocusTo?: () => HTMLElement | null;
  funding?: JoinedShortfallDraft & { onSaved: () => void };
  allocationGap?: number;
  onAllocationSaved?: () => void;
  onRefreshFunding?: () => void;
  onRefreshAllocationBudget?: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [showCut, setShowCut] = useState(false);
  const [allocation, setAllocation] = useState<CutState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cutKey = `${month}:${allocationGap}:${attempt}`;
  useEffect(() => {
    if (!open || !joint || !allocationGap) return;
    const controller = new AbortController();
    void fetch(`/api/monthly-planning/shortfall-cut?month=${encodeURIComponent(month)}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Allocation check failed");
        const { preview, reason } = await response.json() as { preview?: AllocationCutPreview; reason?: string };
        if (controller.signal.aborted) return;
        const matches = preview?.month === month && preview.gap === allocationGap && preview.afterGap === 0;
        setAllocation({ key: cutKey, preview: matches ? preview : undefined, reason: matches ? undefined : reason ?? "refresh" });
      })
      .catch(() => { if (!controller.signal.aborted) setAllocation({ key: cutKey, reason: "error" }); });
    return () => controller.abort();
  }, [open, joint, month, allocationGap, cutKey]);
  const close = guardClose(saving, onClose);
  if (!open) return null;
  const period = new Date(`${month}-01T12:00:00`).toLocaleDateString("en", { month:"long" });
  const state = allocation?.key === cutKey ? allocation : null;
  const cut = joint && onAllocationSaved && (state?.preview?.choices.length || state?.preview?.combined?.length) ? state.preview : null;
  const cutting = joint && (showCut || !!cut && !funding);
  const directFix = joint && !cutting ? funding : undefined;
  const verifiedGap = directFix?.gap ?? (cutting ? allocationGap ?? funding?.gap : undefined);
  const direct = verifiedGap !== undefined;
  const title = cutting ? "Reduce allocations" : directFix ? `Cover the ${fmt(directFix.gap)} MAD gap` :
    joint ? "Fund the Joined plan" : "Budget funding gap";
  const forecast = parts.find(part => part.label === "Contributions still to come");
  const contributions = joint ? undefined : fixes.find(fix => fix.kind === "contributions");
  // General budget actions must not imply that they cover the Joined gap.
  const actions = joint ? [] : fixes.filter(fix => fix.kind !== "contributions");
  const act = (fix: ShortfallFix) => { onClose(); fix.onClick(); };
  const calculation = (
      <details className={direct ? "finance-detail-disclosure shortfall-inline-calculation" : "finance-detail-disclosure"}>
        <summary>{direct ? `Why ${fmt(verifiedGap!)} MAD?` : "How this is calculated"} <ChevronDownIcon size={16} aria-hidden="true" /></summary>
        <div className="finance-detail-content">
          <dl className="shortfall-ledger" aria-label="Shortfall calculation in MAD">
            {parts.map(part => <div key={part.label}>
              <dt>{jointLabels[part.label] ?? part.label}</dt>
              <dd>{part.sign < 0 ? "−" : "+"}{fmt(Math.round(part.amount))}</dd>
            </div>)}
          </dl>
          {!direct && contributions && <Button variant="quiet" size="compact" onClick={() => act(contributions)}>{contributions.label}</Button>}
        </div>
      </details>
  );
  return <BottomSheet open onClose={close} label={`${period} ${title.toLowerCase()}`} size="standard" layered detent="content" lockBackground showHandle restoreFocusTo={restoreFocusTo}>
    <SheetBody className={direct ? "shortfall-sheet shortfall-sheet--direct" : "shortfall-sheet"}>
      <SheetHeader className="contribution-header">
        <h2>{title}</h2><SheetCloseButton onClick={close} aria-label="Close shortfall" />
      </SheetHeader>
      {direct ? <>
        {calculation}
        <p className="shortfall-period shortfall-context">{cutting ? period : `New monthly contributions · ${period}`}</p>
      </> : <div className="shortfall-summary">
        <span className="shortfall-period">{period}</span>
        <p className="shortfall-metric"><strong><Money value={amount} currency /></strong><span>{forecast ? "Still needed after expected contributions" : "Still needed"}</span></p>
      </div>}
      {directFix ? <>
        <ContributionAgreementEditor key={`${month}:${directFix.agreement?.version ?? "new"}:${directFix.targets.anas}:${directFix.targets.salma}`}
          month={month} agreement={directFix.agreement} shares={directFix.shares}
          proposed={directFix.targets} initialTargets={directFix.targets} showHeading={false}
          showAmounts={false} showAdvanceNote={false} readOnlyAmounts editing
          onEditingChange={value => { if (!value) onClose(); }} onBusyChange={setSaving}
          onSaved={() => { onClose(); directFix.onSaved(); }} />
        {!saving && <Button className="shortfall-secondary-path" variant="quiet" size="compact" onClick={() => setShowCut(true)}>Reduce allocations</Button>}
      </> : cutting ? <>
        {cut ? <JoinedAllocationCut key={cutKey} preview={cut} onSaving={setSaving}
          onSaved={() => { onClose(); onAllocationSaved?.(); }} />
          : <section className="shortfall-cut" aria-label="Allocation check">
            {state?.preview ? <EmptyState variant="compact" align="start" announce>No verified cuts cover the full gap without touching protected allocations.</EmptyState>
              : allocationGap && !state ? <SkeletonRegion label="Checking which allocations can be reduced">
                <Skeleton style={{ width: "65%", height: 16, marginBlock: 12 }} />
                <Skeleton style={{ width: "40%", height: 16, marginBlock: 12 }} />
              </SkeletonRegion>
              : <>
                <Banner tone="danger" compact role="alert">{cutMessages[state?.reason ?? "refresh"] ?? cutMessages.refresh}</Banner>
                {allocationGap && (!state?.reason || ["refresh", "error"].includes(state.reason)) &&
                  <Button variant="secondary" size="compact" onClick={() => {
                    if (state?.reason === "refresh") onRefreshAllocationBudget?.();
                    setAttempt(value => value + 1);
                  }}>Retry</Button>}
              </>}
          </section>}
        {funding && !saving && <Button className="shortfall-secondary-path" variant="quiet" size="compact" onClick={() => setShowCut(false)}>Increase contributions instead</Button>}
      </> : <section aria-label={joint ? "Funding status" : "Ways to cover the shortfall"} className="shortfall-options">
        {onRefreshFunding && <Button variant="primary" block onClick={onRefreshFunding}>Refresh funding amounts</Button>}
        {joint && !onRefreshFunding && <p className="contribution-note">The app couldn’t verify a change that covers this gap.</p>}
        {actions.map((fix, index) => {
          const primary = !onRefreshFunding && index === 0;
          return <Button key={fix.label} variant={primary ? "primary" : "quiet"} block={primary} onClick={() => act(fix)}>{fix.label}</Button>;
        })}
      </section>}
      {!direct && calculation}
      <SavingCover saving={saving} label={cutting ? "Saving allocation cut" : "Saving contributions"} />
    </SheetBody>
  </BottomSheet>;
}
