"use client";

import { SheetCloseButton } from "./ui/SheetCloseButton";
import { SheetHeader } from "./ui/SheetLayout";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BudgetScope } from "./app-types";
import type { ContributionStatus } from "./contribution-utils";
import { contributionDue, type DirectSpend } from "./contribution-utils";
import { CategoryIcon } from "./ui/CategoryIcon";
import type { ContributionAgreement, ContributionLedger, Partner, PartnerAmounts } from "../../lib/contribution-agreements";
import { money } from "../../lib/contribution-agreements";
import { fmt, parseAmount, today } from "./app-utils";
import { Money } from "./Money";
import { BottomSheet } from "./ui/BottomSheet";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { SavingCover, guardClose, useBlockingSave } from "./ui/SavingCover";
import { DatePicker, MonthPicker } from "./DatePicker";
import { ChevronDownIcon, ChevronRightIcon } from "./ui/icons";
import { SkeletonRows } from "./ui/Skeleton";
import "./contributions.css";
import "./finance-detail.css";

export const contributionMonthName = (month: string) => new Date(`${month}-01T12:00:00`).toLocaleDateString("en", { month: "long", year: "numeric" });
const person = (partner: Partner) => partner === "anas" ? "Anas" : "Salma";

export function ContributionEntry({ status, scope, onOpen, advancesOnly = false }: { status: ContributionStatus | null; scope: BudgetScope; onOpen: () => void; advancesOnly?: boolean }) {
  const owing = status?.advances?.outstanding;
  const amount = owing ? scope === "joint" ? money(owing.anas + owing.salma) : owing[scope] : 0;
  if (advancesOnly && amount <= 0) return null;
  return <button type="button" className="contribution-entry" onClick={onOpen}>
    <span><span className="contribution-entry-title">{amount > 0 ? "Advances to apply" : "Monthly contributions"}</span>
      {amount <= 0 && <span className="contribution-entry-detail">{status?.agreement ? contributionMonthName(status.agreement.month) : "Review contributions"}</span>}</span>
    <span className="contribution-entry-value">{amount > 0 && <Money value={amount} />}<ChevronRightIcon size={16} /></span>
  </button>;
}

export function ContributionAgreementEditor({ month, agreement, proposed, shares, disabled = false, showHeading = true, showAmounts = true, onSaved, editing: controlledEditing, onEditingChange, onBusyChange, initialTargets, showAdvanceNote = true, readOnlyAmounts = false }: {
  month: string; agreement?: ContributionAgreement; proposed: PartnerAmounts; shares: PartnerAmounts; disabled?: boolean; showHeading?: boolean;
  /** Off where the agreed amounts are already shown next to each partner. */
  showAmounts?: boolean; onSaved: () => void;
  /** Controlled: something else (a tappable fact) opens the editor, so no trigger button is drawn. */
  editing?: boolean; onEditingChange?: (editing: boolean) => void;
  initialTargets?: PartnerAmounts;
  showAdvanceNote?: boolean;
  readOnlyAmounts?: boolean;
  /** The host sheet blocks itself (SavingCover, guarded close) while the agreement saves. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const [ownEditing, setOwnEditing] = useState(false);
  const controlled = controlledEditing !== undefined;
  const editing = controlled ? controlledEditing : ownEditing;
  const setEditing = (value: boolean) => { if (controlled) onEditingChange?.(value); else setOwnEditing(value); };
  const [anas, setAnas] = useState("");
  const [salma, setSalma] = useState("");
  const saveRun = useBlockingSave();
  const [error, setError] = useState("");
  useEffect(() => { onBusyChange?.(saveRun.saving); }, [saveRun.saving]); // eslint-disable-line react-hooks/exhaustive-deps
  const agreementKey = `${month}:${agreement?.version ?? ""}`;
  const lastAgreementKey = useRef(agreementKey);
  useEffect(() => {
    if (lastAgreementKey.current === agreementKey) return;
    lastAgreementKey.current = agreementKey;
    setEditing(false);
    setError("");
  }, [agreementKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (controlled && controlledEditing) { setAnas(String(initialTargets?.anas ?? agreement?.targets.anas ?? money(proposed.anas))); setSalma(String(initialTargets?.salma ?? agreement?.targets.salma ?? money(proposed.salma))); setError(""); } }, [controlled, controlledEditing, initialTargets?.anas, initialTargets?.salma]); // eslint-disable-line react-hooks/exhaustive-deps
  const edit = () => { setAnas(String(agreement?.targets.anas ?? money(proposed.anas))); setSalma(String(agreement?.targets.salma ?? money(proposed.salma))); setEditing(true); setError(""); };
  const save = async () => {
    const a = readOnlyAmounts ? initialTargets?.anas : parseAmount(anas);
    const s = readOnlyAmounts ? initialTargets?.salma : parseAmount(salma);
    if (a == null || s == null || a < 0 || s < 0) { setError("Enter both contribution amounts."); return; }
    setError("");
    try {
      await saveRun.run(async () => {
      const response = await fetch("/api/contribution-agreements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ month, targets: { anas: money(a), salma: money(s) }, shares, expectedVersion: agreement?.version ?? null }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not confirm contributions.");
      });
      setEditing(false); onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not confirm contributions. Refresh and try again."); }
  };
  return <section className="contribution-agreement" aria-label="Monthly contribution agreement">
    {showHeading && <h3>Agreed contributions</h3>}
    {editing || controlled ? <>
      {readOnlyAmounts && initialTargets ? <dl className="contribution-rows">
        <div><dt>Anas</dt><dd><Money value={initialTargets.anas} currency /></dd></div>
        <div><dt>Salma</dt><dd><Money value={initialTargets.salma} currency /></dd></div>
      </dl> : <div className="contribution-fields">
        <label>Anas<input className="field-input" inputMode="decimal" value={anas} onChange={e => setAnas(e.target.value)} /></label>
        <label>Salma<input className="field-input" inputMode="decimal" value={salma} onChange={e => setSalma(e.target.value)} /></label>
      </div>}
      {showAdvanceNote && <p className="contribution-note">Extra contributions are repayable advances.</p>}
      {readOnlyAmounts && <p className="contribution-note">No bank transfer.</p>}
      <div className="contribution-actions">
        <Button variant="primary" block={readOnlyAmounts} disabled={disabled} onClick={() => void save()}>{readOnlyAmounts ? "Confirm new amounts" : "Confirm"}</Button>
        {!readOnlyAmounts && <Button variant="quiet" onClick={() => setEditing(false)}>Cancel</Button>}
      </div>
    </> : <>
      {agreement && showAmounts && <dl className="contribution-rows"><div><dt>Anas</dt><dd><Money value={agreement.targets.anas} /></dd></div><div><dt>Salma</dt><dd><Money value={agreement.targets.salma} /></dd></div></dl>}
      {!controlled && <Button variant="quiet" size="compact" disabled={disabled} onClick={edit}>{agreement ? showAmounts ? "Change" : "Change agreed amounts" : "Set contributions"}</Button>}
    </>}
    {error && <Banner tone="danger" role="alert" compact>{error}</Banner>}
  </section>;
}

export function ContributionDetails({ open, month, personalScope, initialPartner, status, currentAdvances, loading, error, onClose, onChanged, onRetry, onMonthChange, onRecordContribution, restoreFocusTo, focusRecordOnOpen }: {
  open: boolean; month: string;
  /** The signed-in person: the sheet answers for them only. */
  personalScope: Partner;
  /** The partner whose figure was tapped to open this. */
  initialPartner?: Partner; status: ContributionStatus | null; loading: boolean; error: boolean;
  currentAdvances: ContributionLedger | null; onMonthChange: (month: string) => void;
  onClose: () => void; onChanged: () => void; onRetry: () => void;
  onRecordContribution?: (partner: Partner, due: number) => void; restoreFocusTo?: () => HTMLElement | null; focusRecordOnOpen?: boolean;
}) {
  const [repaying, setRepaying] = useState<Partner | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const save = useBlockingSave();
  const [agreementSaving, setAgreementSaving] = useState(false);
  const saving = save.saving || agreementSaving;
  const [saveError, setSaveError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const requestId = useRef("");
  // Keep the agreement editor out of the read view until the named action is chosen.
  const [shown, setShown] = useState<Partner>(initialPartner ?? personalScope);
  const [editingAgreement, setEditingAgreement] = useState(false);
  const applyIds = useRef<Partial<Record<Partner, string>>>({});
  useEffect(() => { if (open) setShown(initialPartner ?? personalScope); }, [open, initialPartner, personalScope]);
  useEffect(() => { if (open) { setEditingAgreement(false); setRepaying(null); setSaveError(""); setUncertain(false); } }, [open, month]);
  const ledger = currentAdvances;
  const outstanding = ledger?.outstanding ?? { anas: 0, salma: 0 };
  // An advance comes off this month's contribution: the offset is dated today, so only the current month can take it.
  const canApply = month === today().slice(0, 7);
  const applicable = (partner: Partner) => canApply && status ? money(Math.min(outstanding[partner], contributionDue(status, partner))) : 0;
  const applyAdvance = async (partner: Partner) => {
    if (saving) return;
    setSaveError("");
    try {
      await save.run(async () => {
      applyIds.current[partner] ??= crypto.randomUUID();
      const response = await fetch("/api/contribution-offsets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partner, amount: applicable(partner), date: today(), requestId: applyIds.current[partner] }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Could not apply the advance.");
      delete applyIds.current[partner];
      });
      // The figures above update with the result, so no extra message.
      onChanged();
    } catch (e) { setSaveError(e instanceof Error ? e.message : "Could not apply the advance. Retry to finish it safely."); }
  };
  const startRepayment = (partner: Partner) => { setRepaying(partner); setAmount(String(outstanding[partner])); setDate(today()); setSaveError(""); setUncertain(false); requestId.current = crypto.randomUUID(); };
  const repay = async () => {
    const value = parseAmount(amount);
    if (!repaying || value == null || value <= 0 || value > outstanding[repaying]) { setSaveError("Enter an amount no greater than the outstanding advance."); return; }
    setSaveError("");
    try {
      await save.run(async () => {
      const response = await fetch("/api/contribution-repayments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partner: repaying, amount: money(value), date, requestId: requestId.current }) });
      const result = await response.json();
      if (response.status >= 500) { setUncertain(true); throw new Error("Could not confirm whether the repayment saved. Retry unchanged details to check safely."); }
      if (!response.ok) throw new Error(result.error ?? "Could not record repayment.");
      });
      setRepaying(null); onChanged();
    } catch (e) { if (e instanceof TypeError) setUncertain(true); setSaveError(e instanceof Error ? e.message : "Could not verify the repayment. Retry with the same details to check it safely."); }
  };
  // The summary already shows the agreed amount.
  const agreementEditor = status ? <ContributionAgreementEditor showHeading={false} showAmounts={false} editing={editingAgreement} onEditingChange={setEditingAgreement} month={month} agreement={status.agreement}
    proposed={{ anas: Math.max(0, money(status.anasPlan - status.anasPersonalDebt)), salma: Math.max(0, money(status.salmaPlan - status.salmaPersonalDebt)) }}
    shares={status.agreement?.shares ?? { anas: .65, salma: .35 }} disabled={!!repaying} onBusyChange={setAgreementSaving} onSaved={onChanged} /> : null;
  const close = guardClose(saving, onClose);
  return <BottomSheet open={open} onClose={close} label="Monthly contributions" size="standard" layered detent="content" lockBackground restoreFocusTo={restoreFocusTo}>
    <div className="contribution-sheet sheet-body">
      <SheetHeader className="contribution-header"><h2>Contributions</h2>
        <SheetCloseButton aria-label="Close contributions" onClick={close} /></SheetHeader>
      <div className="contribution-toolbar">
        {!loading && !error && status && <div className="contribution-partners" role="group" aria-label="Contribution partner">
          {(["anas", "salma"] as const).map(partner => <Button className="finance-detail-context" variant="quiet" size="compact" key={partner} aria-pressed={shown === partner} disabled={saving || !!repaying}
            onClick={() => { setShown(partner); setEditingAgreement(false); }}>{person(partner)}</Button>)}
        </div>}
        <MonthPicker value={month} max={today().slice(0, 7)} onChange={event => event.target.value && onMonthChange(event.target.value)} aria-label="Contribution month" variant="text" align="right" />
      </div>
      {loading ? <SkeletonRows label="Loading contributions" count={4} /> : error || !status ? <Banner tone="danger" role="alert" title="Contributions unavailable" action={<Button variant="quiet" size="compact" onClick={onRetry}>Retry</Button>} /> : <>
        {(() => {
          const me = shown;
          const actual = me === "anas" ? status.anasActual : status.salmaActual;
          const directTotal = me === "anas" ? status.anasDirectSpend : status.salmaDirectSpend;
          const direct = Math.min(Math.max(0, directTotal), Math.max(0, actual));
          const target = status.agreement?.targets[me] ?? (me === "anas" ? status.anasPlan : status.salmaPlan);
          const left = Math.max(0, money(contributionDue(status, me)));
          return <ContributionSummary key={`${month}-${me}`} partner={me} agreed={!!status.agreement} target={target}
            contributed={Math.max(0, actual)} sent={Math.max(0, money(actual - direct))} left={left} categories={status.directByCategory?.[me] ?? []}
            advance={outstanding[me]} applicable={applicable(me)} busy={!!repaying}
            onApply={() => void applyAdvance(me)} onRepay={() => startRepayment(me)} agreementAction={agreementEditor}
            onEditAgreement={() => setEditingAgreement(value => !value)} editingAgreement={editingAgreement}
            onRecord={left >= 0.5 && canApply && onRecordContribution ? () => onRecordContribution(me, left) : undefined}
            focusRecord={Boolean(focusRecordOnOpen && me === (initialPartner ?? personalScope))}
            />;
        })()}
        {ledger && ledger.unappliedRepayments.anas + ledger.unappliedRepayments.salma > 0 && <Banner tone="warning" role="alert">A corrected agreement or transaction left a repayment above the advance. Review repayment activity.</Banner>}
        {repaying && <section className="contribution-repay"><h3>Record repayment</h3><label>Repayment amount<input autoFocus className="field-input" inputMode="decimal" value={amount} disabled={uncertain} onChange={e => { setAmount(e.target.value); requestId.current = crypto.randomUUID(); }} /></label>{uncertain ? <span className="contribution-note">Repayment date: {date}</span> : <DatePicker value={date} max={today()} onChange={event => { setDate(event.target.value); requestId.current = crypto.randomUUID(); }} aria-label="Date money was returned" />}
          <div className="contribution-actions"><Button variant="primary" onClick={() => void repay()}>{uncertain ? "Check repayment" : "Save repayment"}</Button><Button variant="quiet" onClick={() => setRepaying(null)}>Cancel</Button></div>
        </section>}
        {saveError && <Banner tone="danger" role="alert">{saveError}</Banner>}
      </>}
    </div>
    <SavingCover saving={saving} />
  </BottomSheet>;
}

/** Remaining amount first; payments, target, and agreement actions stay separate. */
function ContributionSummary({ partner, target, agreed, contributed, sent, left, categories, advance, applicable, busy, onApply, onRepay, agreementAction, onEditAgreement, editingAgreement, onRecord, focusRecord }: {
  partner: Partner; target: number; agreed: boolean; contributed: number; sent: number; left: number; categories: DirectSpend[];
  advance: number; applicable: number; busy: boolean; onApply: () => void; onRepay: () => void;
  agreementAction?: ReactNode; onEditAgreement: () => void; editingAgreement: boolean; onRecord?: () => void; focusRecord:boolean;
}) {
  const whole$ = (value: number) => fmt(Math.round(value));
  const recordButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!focusRecord || !recordButton.current) return;
    // The child mounts inside the portal on return; focus the opener rather than the new sheet frame.
    const frame = requestAnimationFrame(() => recordButton.current?.focus({ preventScroll:true }));
    return () => cancelAnimationFrame(frame);
  }, [focusRecord]);
  return <>
    <section className="contribution-left" aria-label={`${person(partner)}’s contribution`}>
      {left >= 0.5 ? <>
        <strong className="contribution-due"><Money value={Math.round(left)} currency /></strong>
        <span>Left to contribute</span>
      </> : <strong>{target > 0 ? "All covered" : "Nothing due"}</strong>}
      <p className="contribution-paid">{whole$(contributed)} of {whole$(target)} MAD paid{!agreed && " (planned)"}</p>
      {onRecord && <Button ref={recordButton} block disabled={busy} onClick={onRecord}>Record contribution</Button>}
      {(advance > 0 || applicable > 0) && <div className="contribution-advance">
        {advance > 0 && <span>Advance {whole$(advance)}</span>}
        {applicable > 0 && <Button variant="secondary" size="compact" disabled={busy} aria-label={`Apply ${fmt(applicable)} MAD of ${person(partner)}'s advance to this month`} onClick={onApply}>Apply <Money value={applicable} /></Button>}
        {advance > 0 && <Button variant="quiet" size="compact" disabled={busy} onClick={onRepay}>Record repayment</Button>}
      </div>}
    </section>
    <details className="finance-detail-disclosure" onToggle={event => { if (!event.currentTarget.open && editingAgreement) onEditAgreement(); }}>
      <summary tabIndex={0}>Payment details <ChevronDownIcon size={16} aria-hidden="true" /></summary>
      <div className="finance-detail-content">
        {contributed >= 0.5 && <section className="contribution-in" aria-label="Payments counted">
          <ul>
            {sent >= 0.5 && <li><span>Sent to Joined</span><span>{whole$(sent)}</span></li>}
            {categories.length > 0 && <li className="contribution-in-group">Paid directly</li>}
            {categories.map(category => <li className="contribution-direct-row" key={category.categoryId}><CategoryIcon icon={category.icon} categoryName={category.name} size={20} /><span className="contribution-in-name">{category.name}</span><span>{whole$(category.amount)}</span></li>)}
          </ul>
        </section>}
        <Button variant="quiet" size="compact" disabled={busy} aria-expanded={editingAgreement} onClick={onEditAgreement}>
          {editingAgreement ? "Close contribution editor" : agreed ? "Change agreed amounts" : "Set contributions"}
        </Button>
        <div hidden={!editingAgreement}>{agreementAction}</div>
      </div>
    </details>
  </>;
}
