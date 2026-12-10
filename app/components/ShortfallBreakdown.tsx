"use client";
import type { ShortfallPart } from "./app-utils";
import { fmt } from "./app-utils";
import { BottomSheet } from "./ui/BottomSheet";
import { SheetBody, SheetHeader } from "./ui/SheetLayout";
import { SheetCloseButton } from "./ui/SheetCloseButton";
import { ChevronRightIcon } from "./ui/icons";
import { Money } from "./Money";
import "./shortfall-sheet.css";

export type ShortfallFix = { label: string; detail?: string; onClick: () => void };
const jointLabels: Record<string, string> = {
  "Joint jars hold": "Assigned to joint jars",
  "Joined has": "In Joined",
  "Contributions still to come": "Expected contributions",
  "Kept for advances owed back": "Reserved for repayments",
};

/** A live coverage exception, not a spending total or next month's plan. */
export function ShortfallBreakdown({ open, onClose, month, amount, parts, fixes, restoreFocusTo }: {
  open: boolean; onClose: () => void; month: string; amount: number;
  parts: ShortfallPart[]; fixes: ShortfallFix[]; restoreFocusTo?: () => HTMLElement | null;
}) {
  if (!open) return null;
  const title = `${new Date(`${month}-01T12:00:00`).toLocaleDateString("en", { month: "long" })} ${parts.some(part => part.label === "Joint jars hold") ? "joint " : ""}shortfall`;
  return <BottomSheet open onClose={onClose} label={title} size="standard" detent="content" lockBackground showHandle restoreFocusTo={restoreFocusTo}>
    <SheetBody className="shortfall-sheet">
      <SheetHeader className="contribution-header">
        <h2>{title}</h2><SheetCloseButton onClick={onClose} aria-label="Close shortfall" />
      </SheetHeader>
      <p className="shortfall-metric"><strong><Money value={amount} currency /></strong><span>Still unfunded</span></p>
      <dl className="shortfall-ledger" aria-label="How the shortfall adds up">
        {parts.map(part => <div key={part.label}>
          <dt>{jointLabels[part.label] ?? part.label}</dt>
          <dd>{part.sign < 0 ? "−" : "+"}{fmt(Math.round(part.amount))}</dd>
        </div>)}
      </dl>
      {fixes.length > 0 && <section aria-label="Ways to address the shortfall" className="shortfall-options">
        {fixes.map(fix => <button type="button" key={fix.label} className="shortfall-option" onClick={() => { onClose(); fix.onClick(); }}>
          <span><strong>{fix.label}</strong>{fix.detail && <small>{fix.detail}</small>}</span><ChevronRightIcon size={16} aria-hidden="true" />
        </button>)}
      </section>}
    </SheetBody>
  </BottomSheet>;
}
