"use client";
import { useState } from "react";
import { ContributionAgreementEditor } from "./ContributionDetails";
import { guardClose, SavingCover } from "./ui/SavingCover";
import type { ContributionAgreement, PartnerAmounts } from "@/lib/contribution-agreements";
import type { ShortfallPart } from "./app-utils";
import { fmt } from "./app-utils";
import { BottomSheet } from "./ui/BottomSheet";
import { SheetBody, SheetHeader } from "./ui/SheetLayout";
import { SheetCloseButton } from "./ui/SheetCloseButton";
import { ChevronDownIcon } from "./ui/icons";
import { Button } from "./ui/Button";
import { Money } from "./Money";
import "./shortfall-sheet.css";
import "./finance-detail.css";

export type ShortfallFix = { label: string; kind?: "contributions" | "transfer" | "jars" | "rebalance"; onClick: () => void };
const jointLabels: Record<string, string> = {
  "Joint jars hold": "Assigned to joint jars",
  "Joined has": "In Joined",
  "Contributions still to come": "Expected contributions",
  "Kept for advances owed back": "Reserved for repayments",
};

/** A live coverage exception, not a spending total or next month's plan. */
export function ShortfallBreakdown({ open, onClose, month, amount, parts, fixes, restoreFocusTo, funding }: {
  open: boolean; onClose: () => void; month: string; amount: number;
  parts: ShortfallPart[]; fixes: ShortfallFix[]; restoreFocusTo?: () => HTMLElement | null;
  funding?: { agreement: ContributionAgreement; initialTargets: PartnerAmounts; onSaved: () => void };
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const close = guardClose(saving, onClose);
  if (!open) return null;
  const joint = parts.some(part => part.label === "Joint jars hold");
  const period = new Date(`${month}-01T12:00:00`).toLocaleDateString("en", { month:"long" });
  const title = joint ? "Fund the Joined plan" : "Budget funding gap";
  const forecast = parts.find(part => part.label === "Contributions still to come");
  const contributions = fixes.find(fix => fix.kind === "contributions");
  const actions = fixes.filter(fix => fix.kind !== "contributions");
  const act = (fix: ShortfallFix) => { onClose(); fix.onClick(); };
  return <BottomSheet open onClose={close} label={`${period} ${title.toLowerCase()}`} size="standard" layered detent="content" lockBackground showHandle restoreFocusTo={restoreFocusTo}>
    <SheetBody className="shortfall-sheet">
      <SheetHeader className="contribution-header">
        <h2>{title}</h2><SheetCloseButton onClick={close} aria-label="Close shortfall" />
      </SheetHeader>
      <div className="shortfall-summary">
        <span className="shortfall-period">{period}</span>
        <p className="shortfall-metric"><strong><Money value={amount} currency /></strong><span>{forecast ? "Still needed after expected contributions" : "Still needed"}</span></p>
      </div>
      {editing && funding ? <>
        <p className="contribution-note">Updates what each partner agreed to put in. This doesn’t move money.</p>
        <ContributionAgreementEditor month={month} agreement={funding.agreement} shares={funding.agreement.shares}
          proposed={funding.initialTargets} initialTargets={funding.initialTargets} showHeading={false} showAmounts={false} showAdvanceNote={false}
          editing={editing} onEditingChange={setEditing} onBusyChange={setSaving}
          onSaved={() => { onClose(); funding.onSaved(); }} />
      </> : <section aria-label="Ways to cover the shortfall" className="shortfall-options">
        {funding && <Button variant="primary" block onClick={() => setEditing(true)}>Increase agreed contributions</Button>}
        {actions.map((fix, index) => <Button key={fix.label} variant={!funding && index === 0 ? "primary" : "quiet"} block={!funding && index === 0} onClick={() => act(fix)}>{fix.label}</Button>)}
      </section>}
      <details className="finance-detail-disclosure">
        <summary tabIndex={0}>How this is calculated <ChevronDownIcon size={16} aria-hidden="true" /></summary>
        <div className="finance-detail-content">
          <dl className="shortfall-ledger" aria-label="Shortfall calculation in MAD">
            {parts.map(part => <div key={part.label}>
              <dt>{jointLabels[part.label] ?? part.label}</dt>
              <dd>{part.sign < 0 ? "−" : "+"}{fmt(Math.round(part.amount))}</dd>
            </div>)}
          </dl>
          {contributions && <Button variant="quiet" size="compact" onClick={() => act(contributions)}>{contributions.label}</Button>}
        </div>
      </details>
      <SavingCover saving={saving} label="Saving contributions" />
    </SheetBody>
  </BottomSheet>;
}
