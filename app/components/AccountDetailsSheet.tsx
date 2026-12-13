"use client";
import { SheetCloseButton } from "./ui/SheetCloseButton";
import { accountIconSource, categoryIconSource } from "../../lib/category-icons";

import { SheetHeader } from "./ui/SheetLayout";

import { changeBalanceCheck } from "../../lib/balance-check-actions";
import { money, type BalanceCheckView } from "../../lib/balance-checks";
import { Skeleton, SkeletonRegion } from "./ui/Skeleton";
import { DatePicker } from "./DatePicker";
import { ChoicePicker } from "./ChoicePicker";
import "./finance-detail.css";

import { useState, useMemo, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { createPortal } from "react-dom";
import { Tabs } from "@base-ui/react/tabs";
import type { AccountHistorySnapshot } from "@/lib/account-history";
import { AccountHistory } from "./AccountHistory";
import { BottomSheet } from "./ui/BottomSheet";
import { CategoryIcon } from "./ui/CategoryIcon";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import "./sheet-components.css";
import "./ui/screen-hero.css";
import "./account-details.css";
import { EmptyState } from "./ui/EmptyState";
import { LiquidSegments } from "./ui/LiquidGlass";
import { SavingCover, useBlockingSave } from "./ui/SavingCover";
import { TransactionRow } from "./ui/TransactionRow";
import { canEditActivityTransaction } from "@/lib/activity-transaction";
import { shortenPersonalAccountLabel } from "@/lib/home-accounts";
import { Money, Currency } from "./Money";
import type { Account, Category, Transaction } from "./app-types";
import { fmt, fmtDate, parseAmount, assignableOf } from "./app-utils";
import {
  BanknoteIcon,
  TransferIcon,
  ScaleIcon,
  XIcon,
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
} from "./ui/icons";

type AccountDetailsSheetProps = {
  contributions?: ReactNode;
  open: boolean;
  savedCountForReview?: number;
  startBalanceCheck?: boolean;
  balanceCheck?: BalanceCheckView;
  onBalanceCheckChanged?: () => Promise<void>;
  onBalanceCheckSaved?: (accountId: string, check: BalanceCheckView | null) => void;
  account: Account | null;
  personalLabelScope?: "anas" | "salma";
  homeDetailAccounts?: Account[];
  onSelectHomeAccount?: (accountId: string) => void;
  transactions: Transaction[];
  historySnapshot?: AccountHistorySnapshot | null;
  historyRefreshing?: boolean;
  categories: Category[];
  homeMonth: string;
  onClose: () => void;
  onMove: (account: Account) => void;
  onIncome: (account: Account) => void;
  fundChoices?: Category[];
  onFundCategory?: (account: Account, category: Category) => void;
  onReconcileSuccess: (message: string) => void;
  onTransactionsChanged?: () => void;
  onEditActivity?: (transaction: Transaction, opener: HTMLButtonElement) => void;
  /** Desktop Accounts panel: render into this pane instead of opening a dialog. */
  embedIn?: HTMLElement | null;
};

type AddedTxn = {
  id: string;
  name: string;
  amount: number;
  type: "Expense" | "Income";
  date: string;
};

function fmtMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export function AccountDetailsSheet({
  contributions,
  open,
  savedCountForReview,
  startBalanceCheck = false,
  balanceCheck,
  onBalanceCheckChanged,
  onBalanceCheckSaved,
  account,
  personalLabelScope,
  homeDetailAccounts,
  onSelectHomeAccount,
  transactions,
  historySnapshot,
  historyRefreshing = false,
  categories,
  homeMonth,
  onClose,
  onMove,
  onIncome,
  fundChoices = [],
  onFundCategory,
  onReconcileSuccess,
  onTransactionsChanged,
  onEditActivity,
  embedIn,
}: AccountDetailsSheetProps) {
  const reducedMotion = useReducedMotion();
  const [showReconcile, setShowReconcile] = useState(false);
  const [checkVersion, setCheckVersion] = useState<string | null>(null);
  // Every write here (check save or resolve, reconcile, missed transaction, undo) blocks the sheet with one cover.
  const save = useBlockingSave();
  const [saveLabel, setSaveLabel] = useState("Saving");
  const [checkMessage, setCheckMessage] = useState<string | null>(null);
  const [actualBalance, setActualBalance] = useState("");
  const [reconcileError, setReconcileError] = useState("");
  const [liveBalance, setLiveBalance] = useState(0);
  const [addedTxns, setAddedTxns] = useState<AddedTxn[]>([]);
  const [showAddTxn, setShowAddTxn] = useState(false);
  const [txnType, setTxnType] = useState<"Expense" | "Income">("Expense");
  const [txnAmount, setTxnAmount] = useState("");
  const [txnName, setTxnName] = useState("");
  const [txnCategoryId, setTxnCategoryId] = useState("");
  const [txnDate, setTxnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txnError, setTxnError] = useState("");

  const [switchedAccount, setSwitchedAccount] = useState<string | null>(null);
  const [view, setView] = useState<"overview" | "history">("overview");
  const [historyMonth, setHistoryMonth] = useState(homeMonth);

  // Reset when sheet opens for a (possibly different) account
  useEffect(() => {
    if (open) {
      setHistoryMonth(homeMonth);
      setView("overview");
      setLiveBalance(account?.balance ?? 0);
      setShowReconcile(startBalanceCheck);
      setCheckVersion(balanceCheck?.version ?? null);
      setCheckMessage(null);
      setActualBalance(balanceCheck ? String(balanceCheck.estimatedActual) : savedCountForReview != null ? String(savedCountForReview) : "");
      setReconcileError("");
      setAddedTxns([]);
      setShowAddTxn(false);
      setTxnType("Expense");
      setTxnAmount("");
      setTxnName("");
      setTxnCategoryId("");
      setTxnDate(new Date().toISOString().slice(0, 10));
      setTxnError("");
    }
  }, [open, homeMonth, account?.id]);

  const handleClose = () => {
    if (save.saving) return;
    setSwitchedAccount(null);
    setShowReconcile(false);
    setActualBalance("");
    setReconcileError("");
    setView("overview");
    setShowAddTxn(false);
    setAddedTxns([]);
    setTxnError("");
    onClose();
  };

  const reconcileBackRef = useRef<HTMLButtonElement>(null);
  const checkButtonRef = useRef<HTMLButtonElement>(null);
  const closeReconcile = () => {
    if (save.saving) return;
    setShowReconcile(false);
    setActualBalance("");
    setReconcileError("");
    setShowAddTxn(false);
    setAddedTxns([]);
    setTxnError("");
    // Back to the account: focus returns to the action that opened the step.
    requestAnimationFrame(() => checkButtonRef.current?.focus({ preventScroll: true }));
  };

  // homeMonth transactions involving this account — expenses/income by accountId,
  // transfers by fromAccountId or toAccountId
  const monthTxns = useMemo(() => {
    if (!account) return [];
    const id = account.id;
    return transactions.filter(t => {
      if (!t.date?.startsWith(homeMonth)) return false;
      if (t.type === "Transfer") return t.fromAccountId === id || t.toAccountId === id;
      return t.accountId === id;
    });
  }, [account, transactions, homeMonth]);

  // All activity for this month, sorted newest first
  const allActivityTxns = useMemo(() => {
    return [...monthTxns].sort((a, b) => {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return b.date.localeCompare(a.date);
    });
  }, [monthTxns]);

  // Reconcile
  const parsedActual = parseAmount(actualBalance) ?? NaN;
  const difference = Number.isFinite(parsedActual) ? parsedActual - liveBalance : null;
  const isFullyReconciled = difference !== null && Math.abs(difference) < 0.01;

  const activeCategories = useMemo(
    () => categories.filter(c => !c.snoozed && !c.archived),
    [categories],
  );
  // A missed expense found by counting was really spent: when its category can't cover it, it still
  // saves once confirmed and the category goes below zero (design.md, "Overspending").
  const txnCategory = txnType === "Expense" ? activeCategories.find(c => c.id === txnCategoryId) : undefined;
  const txnParsed = parseAmount(txnAmount) ?? 0;
  const txnBelowZero = txnCategory?.available != null && txnParsed > txnCategory.available + 0.005 ? txnParsed - txnCategory.available : 0;

  const changeCheck = async (action: "save" | "close") => {
    if (!account || save.saving) return;
    setReconcileError(""); setCheckMessage(null); setSaveLabel("Saving");
    try {
      await save.run(() => changeBalanceCheck({ action, accountId: account.id, actualBalance: parsedActual, expectedVersion: checkVersion }, {
        committed: check => {
          setCheckVersion(check?.version ?? null);
          onBalanceCheckSaved?.(account.id, check);
          setCheckMessage(action === "save" ? "Balance check saved. Transactions unchanged." : "Balance check resolved.");
        },
        refresh: onBalanceCheckChanged,
        refreshFailed: () => setCheckMessage(action === "save" ? "Balance check saved. Refresh to update other checks." : "Balance check resolved. Refresh to update other checks."),
      }));
    } catch (error) { setReconcileError(error instanceof Error ? error.message : "Could not save the check."); }
  };

  const submitReconcile = async () => {
    if (!account || !Number.isFinite(parsedActual)) return;
    setReconcileError(""); setSaveLabel("Saving");
    try {
      await save.run(async () => {
      const res = await fetch("/api/reconciliations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: account.id,
          actualBalance: parsedActual,
          currentBalance: liveBalance,
          date: new Date().toISOString().slice(0, 10),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not reconcile");
      // The reconciliation is saved; a failed refresh of other checks must not read as a failed save.
      try { await onBalanceCheckChanged?.(); } catch { /* the page refresh reports its own errors */ }
      });
      // The page's toast is the only confirmation; the step closes straight away.
      onReconcileSuccess(`${account.label} reconciled`);
      setShowReconcile(false);
      setActualBalance("");
      setAddedTxns([]);
      setShowAddTxn(false);
      requestAnimationFrame(() => checkButtonRef.current?.focus({ preventScroll: true }));
    } catch (e: unknown) {
      setReconcileError(e instanceof Error ? e.message : "Could not reconcile. The balance is unchanged.");
    }
  };

  const submitAddTxn = async () => {
    if (!account) return;
    const amt = parseAmount(txnAmount) ?? NaN;
    if (!Number.isFinite(amt) || amt <= 0) {
      setTxnError("Enter a valid amount");
      return;
    }
    if (txnType === "Expense" && !txnCategoryId) {
      setTxnError("Choose a category");
      return;
    }
    setTxnError(""); setSaveLabel("Saving");
    const name = txnName.trim() || (txnType === "Expense" ? "Missed expense" : "Missed income");
    try {
      await save.run(async () => {
      const res = await fetch(txnType === "Expense" ? "/api/expense" : "/api/monthly-income", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          txnType === "Expense"
            ? { name, amount: amt, accountId: account.id, categoryId: txnCategoryId, date: txnDate, ...(txnBelowZero > 0 ? { overspend: true } : {}) }
            : { name, amount: amt, accountId: account.id, date: txnDate },
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not add transaction");
      const id = txnType === "Expense" ? data.id : data.income?.id;
      setAddedTxns(prev => [...prev, { id, name, amount: amt, type: txnType, date: txnDate }]);
      setLiveBalance(prev => prev + (txnType === "Income" ? amt : -amt));
      setTxnAmount("");
      setTxnName("");
      if (checkVersion) {
        // This is a missing transaction already reflected in the physical count.
        try {
        const response = await fetch("/api/balance-checks", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "include", accountId: account.id, expectedVersion: checkVersion, transactionId: id }) });
        const result = await response.json();
        if (response.ok) setCheckVersion(result.check.version);
        else setTxnError(`Transaction saved. ${result.error ?? "Update the actual count before relying on this check."}`);
        } catch { setTxnError("Transaction saved. Update the actual balance before relying on this check."); }
        await onBalanceCheckChanged?.();
      }
      onTransactionsChanged?.();
      });
    } catch (e: unknown) {
      setTxnError(e instanceof Error ? e.message : "Could not add transaction");
    }
  };

  const undoAddedTxn = async (id: string) => {
    const removed = addedTxns.find(t => t.id === id);
    if (!removed || save.saving) return;
    setTxnError(""); setSaveLabel("Deleting");
    try {
      await save.run(async () => {
      const response = await fetch("/api/transactions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not undo the transaction.");
      setAddedTxns(prev => prev.filter(t => t.id !== id));
      setLiveBalance(prev => prev - (removed.type === "Income" ? removed.amount : -removed.amount));
      onTransactionsChanged?.();
      await onBalanceCheckChanged?.();
      });
    } catch (error) { setTxnError(error instanceof Error ? error.message : "Could not undo the transaction."); }
  };

  if (!account) return null;

  const accountHeading = (item: Account) => personalLabelScope
    ? shortenPersonalAccountLabel(item.label, personalLabelScope) || item.type || "Account"
    : item.label;
  const heading = accountHeading(account);
  const showType = account.type && account.type.toLowerCase() !== heading.toLowerCase();
  const compactWallet = !!homeDetailAccounts && !embedIn;
  const canSwitch = compactWallet && !showReconcile && (homeDetailAccounts?.length ?? 0) > 1;
  const walletDetail = compactWallet && !showReconcile;
  const animateSwitch = walletDetail && switchedAccount === account.id && !reducedMotion;
  const unassigned = assignableOf(account);
  const balance = (
    <div className="account-wallet-balance" style={heroStyle} key={account.id} data-switching={animateSwitch || undefined}>
      <p className="account-wallet-label" style={heroLabelStyle}>Balance</p>
      <p className="account-wallet-amount" style={{ ...heroValueStyle, color: account.balance != null && account.balance < 0 ? "var(--danger)" : undefined }}>
        {account.balance == null ? <span className="account-balance-unavailable">Unavailable</span> : <Money value={account.balance} currency subtleDecimals />}
      </p>
      {unassigned != null && (!walletDetail || Math.abs(unassigned) >= .005) &&
        <p className="account-wallet-sub" style={heroSubStyle}><Money value={unassigned} /> unassigned</p>}
    </div>
  );
  const shortLabels = fundChoices.map(category => personalLabelScope
    ? shortenPersonalAccountLabel(category.name, personalLabelScope) || category.name
    : category.name);
  const labelCounts = new Map<string, number>();
  for (const label of shortLabels) {
    const key = label.toLowerCase();
    labelCounts.set(key, (labelCounts.get(key) ?? 0) + 1);
  }

  const body = (
      <Tabs.Root value={view} onValueChange={value => { if (value === "overview" || value === "history") setView(value); }}
        className="account-desktop-layout" data-embedded={embedIn ? "" : undefined} style={innerStyle}>

        {/* Header */}
        {walletDetail ? (
          <SheetHeader className="account-desktop-header account-wallet-header">
            <div className="account-wallet-heading">
              <div className="account-wallet-name">
                <h2>{heading}{canSwitch && <ChevronDownIcon size={16} aria-hidden="true" />}</h2>
                {canSwitch && <select aria-label="Switch account" value={account.id} onChange={event => {
                  const nextId = event.currentTarget.value;
                  if (save.saving || !homeDetailAccounts?.some(item => item.id === nextId)) return;
                  setSwitchedAccount(nextId);
                  onSelectHomeAccount?.(nextId);
                }}>
                  {homeDetailAccounts?.map(item => <option key={item.id} value={item.id}>{accountHeading(item)}</option>)}
                </select>}
              </div>
              <SheetCloseButton onClick={handleClose} aria-label="Close" />
            </div>
            <div className="account-wallet-content">
              {balance}
              <div key={`art-${account.id}`} className="account-wallet-art" data-switching={animateSwitch || undefined}>
                <CategoryIcon icon={accountIconSource(account.type)} size={64} />
              </div>
            </div>
          </SheetHeader>
        ) : (
        <SheetHeader className="account-desktop-header" style={headerStyle}>
          <div style={acctIdentityStyle}>
            <div style={iconCircleStyle}><CategoryIcon icon={accountIconSource(account.type)} size={24} /></div>
            <div>
              <h2 style={acctNameStyle}>{heading}</h2>
              {showType && <p style={acctTypeStyle}>{account.type}</p>}
            </div>
          </div>
          {!embedIn && <SheetCloseButton onClick={handleClose} aria-label="Close" />}
        </SheetHeader>
        )}

        {!showReconcile && <Tabs.List className="reflect-hero-switch account-view-tabs" aria-label="Account view">
          <Tabs.Tab value="overview" className="reflect-view-tab">Overview</Tabs.Tab>
          <Tabs.Tab value="history" className="reflect-view-tab">History</Tabs.Tab>
        </Tabs.List>}

        <Tabs.Panel value="overview" className="account-overview-panel">
        <div className="account-desktop-overview">
        {showReconcile ? (
          // Check balance is a step inside this sheet, not a second dialog: it takes the balance panel's place,
          // so the month's activity stays in view to spot a missing transaction.
          <motion.section key="check" aria-label="Check balance" style={reconcilePanelStyle}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }} animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
            <div style={reconcileHeaderStyle}>
              <button type="button" ref={reconcileBackRef} onClick={closeReconcile} aria-label={`Back to ${account.label}`} className="sheet-icon-button"><ChevronLeftIcon size={20} /></button>
              <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                <h3 style={reconcileTitleStyle}>Check balance</h3>
                {balanceCheck && <p style={reconcileHintStyle}>Checked {new Date(balanceCheck.checkedAt).toLocaleDateString("en-GB", { timeZone: "Africa/Casablanca", day: "numeric", month: "short" })}</p>}
              </div>
            </div>
            {/* While a save runs, SavingCover makes the whole sheet read-only: a changed number would no longer match what is being saved. */}
            <div style={reconcileRowStyle}>
              <label style={reconcileFieldStyle}>
                <span style={reconcileLabelStyle}>App balance</span>
                <div style={reconcileReadonlyStyle}>
                  <Money value={liveBalance} />
                </div>
              </label>
              <label style={reconcileFieldStyle}>
                <span style={reconcileLabelStyle}>Actual balance</span>
                <div style={reconcileInputWrapStyle}>
                  <input
                    type="text"
                    value={actualBalance}
                    onChange={e => setActualBalance(e.target.value)}
                    placeholder="0"
                    aria-label="Actual balance"
                    inputMode="decimal"
                    style={reconcileInputStyle}
                    autoFocus
                  />
                  <Currency style={reconcileCurrencyStyle} />
                </div>
              </label>
            </div>

            {difference !== null && (
              <div style={differenceBandStyle(difference)}>
                <span style={differenceLabelStyle}>Difference</span>
                <strong style={{ fontVariantNumeric: "tabular-nums" }}>
                  {difference > 0 ? "+" : ""}{fmt(Math.round(difference * 100) / 100)}
                </strong>
              </div>
            )}

            {/* Add missed transaction — shrinks the difference above instead of reconciling it away */}
            {((difference !== null && difference !== 0) || showAddTxn || addedTxns.length > 0) && <div style={addTxnSectionStyle}>
              <div style={addTxnHeaderRowStyle}>
                <p style={addTxnHintStyle}>Missing a transaction before this count?</p>
                <Button variant="quiet" size="compact" icon={showAddTxn ? undefined : <PlusIcon />} onClick={() => { setShowAddTxn(v => !v); setTxnError(""); }} style={{ flexShrink: 0 }}>
                  {showAddTxn ? "Cancel" : "Add transaction"}
                </Button>
              </div>

              {showAddTxn && (
                <div style={addTxnFormStyle}>
                  {/* The composer's transaction type control, so the choice is exposed as a selection. */}
                  <LiquidSegments aria-label="Transaction type" value={txnType}
                    onValueChange={value => { if (value === "Expense" || value === "Income") setTxnType(value); }}
                    items={[{ value: "Expense", label: "Expense" }, { value: "Income", label: "Income" }]} />

                  <label style={reconcileFieldStyle}>
                    <span style={reconcileLabelStyle}>Amount</span>
                    <span style={reconcileInputWrapStyle}>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={txnAmount}
                      onChange={e => setTxnAmount(e.target.value)}
                      placeholder="0"
                      style={reconcileInputStyle}
                    />
                    <Currency style={reconcileCurrencyStyle} />
                    </span>
                  </label>

                  <label style={reconcileFieldStyle}>
                  <span style={reconcileLabelStyle}>{txnType === "Expense" ? "Description (optional)" : "Source (optional)"}</span>
                  <input
                    type="text"
                    value={txnName}
                    onChange={e => setTxnName(e.target.value)}
                    className="field-input"
                  />
                  </label>

                  {txnType === "Expense" && (
                    <ChoicePicker aria-label="Category"
                      value={txnCategoryId}
                      onChange={e => setTxnCategoryId(e.target.value)}
                    >
                      <option value="">Category…</option>
                      {activeCategories.map(c => (
                        <option key={c.id} value={c.id} data-icon={categoryIconSource(c.icon, c.name)}>{c.name}</option>
                      ))}
                    </ChoicePicker>
                  )}

                  <DatePicker
                    value={txnDate}
                    onChange={e => setTxnDate(e.target.value)}
                    max={new Date().toISOString().slice(0, 10)}
                  />

                  {txnBelowZero > 0 && txnCategory && <Banner tone="warning" compact><strong>{txnCategory.name}</strong> goes <strong>{fmt(Math.round(txnBelowZero))}</strong> below zero.</Banner>}
                  {txnError && <Banner role="alert" tone="danger" compact>{txnError}</Banner>}

                  <Button variant="secondary" block onClick={() => void submitAddTxn()}>
                    {txnBelowZero > 0 ? "Save anyway" : `Add ${txnType.toLowerCase()}`}
                  </Button>
                </div>
              )}

              {addedTxns.length > 0 && (
                <div style={addedListStyle}>
                  {addedTxns.map(t => (
                    <div key={t.id} style={addedRowStyle}>
                      <span style={addedNameStyle}>{t.name}</span>
                      <span style={{
                        ...addedAmtStyle,
                        color: "var(--text2)",
                      }}>
                        {t.type === "Income" ? "+" : "−"}{fmt(t.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => undoAddedTxn(t.id)}
                        aria-label={`Remove ${t.name}`}
                        className="sheet-icon-button sheet-icon-button--muted"
                      >
                        <XIcon size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>}

            {checkMessage && <Banner tone="success" compact role="status">{checkMessage}</Banner>}
            {reconcileError && (
              <Banner role="alert" tone="danger" compact>{reconcileError}</Banner>
            )}
            {(() => {
              // One main button that follows the difference; saving the count for later stays a quiet action.
              const canResolve = Boolean(checkVersion && isFullyReconciled && balanceCheck && money(parsedActual - balanceCheck.estimatedActual) === 0);
              const showSaveLink = Number.isFinite(parsedActual) && !isFullyReconciled;
              return <>
                {canResolve ? (
                  <Button variant="primary" block onClick={() => void changeCheck("close")} style={{ marginTop: 8 }}>Mark resolved</Button>
                ) : (
                  <Button variant="primary" block onClick={() => void submitReconcile()} disabled={!Number.isFinite(parsedActual)} style={{ marginTop: 8 }}>
                    {isFullyReconciled ? "Mark as reconciled" : "Reconcile difference"}
                  </Button>
                )}
                {showSaveLink && (
                  <Button variant="quiet" size="compact" onClick={() => void changeCheck("save")} style={{ alignSelf: "center" }}>
                    {checkVersion ? "Update actual balance" : savedCountForReview != null ? "Confirm balance" : "Save for later"}
                  </Button>
                )}
              </>;
            })()}
          </motion.section>
        ) : (<>
        {!walletDetail && balance}

        {/* Action buttons */}
        <div className="account-quick-actions" style={actionsRowStyle}>
          <ActionBtn
            icon={<TransferIcon size={20} />}
            label="Move money"
            ariaLabel="Move money"
            onClick={() => { handleClose(); onMove(account); }}
          />
          <ActionBtn
            icon={<BanknoteIcon size={20} />}
            label="Add income"
            ariaLabel="Add income"
            onClick={() => { handleClose(); onIncome(account); }}
          />
          <ActionBtn
            icon={<ScaleIcon size={20} />}
            label="Check balance"
            ariaLabel="Check balance"
            buttonRef={checkButtonRef}
            onClick={() => { setCheckVersion(balanceCheck?.version ?? null); setActualBalance(balanceCheck ? String(balanceCheck.estimatedActual) : savedCountForReview != null ? String(savedCountForReview) : ""); setCheckMessage(null); setShowReconcile(true); }}
          />
        </div>
        {onFundCategory && fundChoices.length > 0 && (
          <details className="finance-detail-disclosure account-fund-disclosure" key={account.id}>
            <summary tabIndex={0}>Fund a category <ChevronDownIcon size={16} aria-hidden="true" /></summary>
            <ul className="account-fund-options" role="list" aria-label="Categories to fund">
              {fundChoices.map((category, index) => <li key={category.id}>
                <button type="button" disabled={save.saving} onClick={() => {
                  if (!save.saving) { handleClose(); onFundCategory(account, category); }
                }}>
                  <CategoryIcon icon={category.icon} categoryName={category.name} size={22} />
                  <span>{(labelCounts.get(shortLabels[index].toLowerCase()) ?? 0) > 1 ? category.name : shortLabels[index]}</span>
                  <ChevronRightIcon size={15} aria-hidden="true" />
                </button>
              </li>)}
            </ul>
          </details>
        )}

        {contributions}
        </>)}
        </div>
        <div className="account-desktop-activity">
          <section className="account-activity" aria-label={`Activity in ${fmtMonth(homeMonth)}`}>
            <h3 className="account-section-heading">Activity in {fmtMonth(homeMonth)}</h3>
            {allActivityTxns.length === 0 ? <EmptyState align="start" action={!showReconcile && <Button variant="quiet" size="compact" onClick={() => setView("history")}>View history</Button>}>
              No transactions for this account this month.
            </EmptyState> : (() => {
              const groups = new Map<string, Transaction[]>();
              for (const transaction of allActivityTxns) {
                const key = transaction.date?.slice(0, 10) ?? "";
                const group = groups.get(key) ?? [];
                group.push(transaction);
                groups.set(key, group);
              }
              return Array.from(groups, ([day, entries]) => <div key={day} className="account-activity-day">
                <h4>{day ? fmtDate(day) : "No date"}</h4>
                <div className="row-list">{entries.map(t => {
                  const cat = categories.find(c => c.id === t.category);
                  const isIncome = t.type === "Income";
                  const isTransfer = t.type === "Transfer";
                  const isPositive = isIncome || (isTransfer && t.toAccountId === account.id);
                  return <TransactionRow key={t.id} title={t.name}
                    subtitle={isTransfer ? isPositive ? "Transfer in" : "Transfer out" : isIncome ? undefined : cat?.name}
                    amount={t.amount} tone={isIncome ? "income" : isTransfer ? "transfer" : "expense"} prefix={isPositive ? "+" : "−"}
                    onClick={onEditActivity && canEditActivityTransaction(t, { accountId: account.id })
                      ? event => onEditActivity(t, event.currentTarget) : undefined}
                    icon={isIncome ? <BanknoteIcon size={16} /> : isTransfer ? <TransferIcon size={16} /> : <CategoryIcon icon={cat?.icon ?? null} categoryName={cat?.name} size={20} />}
                  />;
                })}</div>
              </div>);
            })()}
          </section>
        </div>
        </Tabs.Panel>

        <Tabs.Panel value="history" className="account-history-panel" keepMounted>
          {open && <AccountHistory key={account.id} account={account} active={view === "history"}
            month={historyMonth} onMonthChange={setHistoryMonth} categories={categories} snapshot={historySnapshot}
            refreshing={historyRefreshing} />}
        </Tabs.Panel>
      </Tabs.Root>
  );

  // On desktop the Accounts panel shows this account beside the list: same content, no dialog of its own.
  // Embedded, the cover takes the whole screen so the Accounts list beside it is blocked too.
  if (embedIn) return createPortal(<>{body}<SavingCover saving={save.saving} label={saveLabel} fill="screen" /></>, embedIn);

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      label={`${heading} details`}
      lockBackground
      detent="content"
      size="account"
      desktopViewportCentered
      snapPoints={[0, 0.88]}
      initialSnap={1}
      maxHeight="calc(100dvh - 20px)"
      panelStyle={panelStyle}
      contentStyle={{ paddingTop: 0 }}
    >
      {body}
      <SavingCover saving={save.saving} label={saveLabel} />
    </BottomSheet>
  );
}

function ActionBtn({
  icon,
  label,
  ariaLabel,
  onClick,
  buttonRef,
}: {
  buttonRef?: React.Ref<HTMLButtonElement>;
  icon: React.ReactNode;
  label: string;
  ariaLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="account-action-tile"
    >
      <span style={actionIconStyle} aria-hidden="true">{icon}</span>
      <span style={actionLabelStyle}>{label}</span>
    </button>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const panelStyle: CSSProperties = {
  borderRadius: "var(--radius-sheet)",
  overflow: "hidden",
};

const innerStyle: CSSProperties = {
  padding: "16px 24px calc(24px + env(safe-area-inset-bottom, 0px))",
  display: "grid",
  gap: 16,
};

const headerStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
};

const acctIdentityStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 12,
};

const iconCircleStyle: CSSProperties = {
  width: 44,
  height: 44,
  borderRadius: "var(--radius-control)",
  background: "var(--surface2)",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

const acctNameStyle: CSSProperties = {
  margin: 0,
  fontSize: 20,
  lineHeight: "24px",
  fontWeight: 600,
  color: "var(--text)",
};

const acctTypeStyle: CSSProperties = {
  margin: "4px 0 0",
  fontSize: 13,
  lineHeight: "16px",
  color: "var(--muted)",
};


const heroStyle: CSSProperties = { display: "grid", gap: 6, minWidth: 0 };

const heroLabelStyle: CSSProperties = {
  margin: 0,
  fontSize: 13,
  lineHeight: "16px",
  fontWeight: 600,
  color: "var(--muted)",
};

/** The sheet's main number, set like every sheet's (category Available, bill amount): 34px, medium weight, body font. */
const heroValueStyle: CSSProperties = {
  margin: 0,
  fontSize: 34,
  fontWeight: 500,
  lineHeight: 1,
  color: "var(--text)",
  fontVariantNumeric: "tabular-nums",
};

const heroSubStyle: CSSProperties = {
  margin: 0,
  fontSize: 13,
  lineHeight: "16px",
  color: "var(--muted)",
  fontVariantNumeric: "tabular-nums",
};

const actionsRowStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 8,
};


const actionLabelStyle: CSSProperties = {
  fontSize: 13,
  lineHeight: "16px",
  fontWeight: 500,
  textAlign: "center",
  overflowWrap: "anywhere",
};

const actionIconStyle: CSSProperties = {
  width: 20,
  height: 20,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

// Reconcile panel
const reconcilePanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 16,
  minWidth: 0,
};

const reconcileHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 4,
  marginLeft: -12,
};


const reconcileTitleStyle: CSSProperties = {
  margin: 0,
  fontSize: 15,
  lineHeight: "22px",
  fontWeight: 600,
  color: "var(--text)",
  overflowWrap: "anywhere",
};

const reconcileHintStyle: CSSProperties = {
  fontSize: 13,
  color: "var(--muted)",
  lineHeight: "16px",
  margin: 0,
};

const reconcileRowStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
  gap: 12,
  minWidth: 0,
};

const reconcileFieldStyle: CSSProperties = {
  display: "grid",
  minWidth: 0,
  gap: 8,
};

const reconcileLabelStyle: CSSProperties = {
  fontSize: 13,
  lineHeight: "16px",
  fontWeight: 600,
  color: "var(--muted)",
};

/** A read-only figure: plain text on the sheet, never boxed like an input it isn't. Same height as the input beside it. */
const reconcileReadonlyStyle: CSSProperties = {
  minWidth: 0,
  overflowWrap: "anywhere",
  minHeight: 48,
  display: "flex",
  alignItems: "center",
  fontSize: 15,
  fontWeight: 600,
  color: "var(--text2)",
  fontVariantNumeric: "tabular-nums",
};

/** Same look as .field-input (border, radius, surface), with the currency inside. */
const reconcileInputWrapStyle: CSSProperties = {
  minWidth: 0,
  width: "100%",
  minHeight: 48,
  borderRadius: "var(--radius-control)",
  border: "1px solid var(--border)",
  background: "var(--surface)",
  display: "flex",
  alignItems: "center",
  gap: 4,
  padding: "0 12px",
};

const reconcileInputStyle: CSSProperties = {
  flex: "1 1 0%",
  width: 0,
  minWidth: 0,
  background: "transparent",
  border: "none",
  fontSize: 15,
  fontWeight: 600,
  color: "var(--text)",
  padding: 0,
};

const reconcileCurrencyStyle: CSSProperties = { flexShrink: 0 };

/** Flat on the sheet like any notice: the colour of the number carries the state, not a tinted band. */
const differenceBandStyle = (diff: number): CSSProperties => ({
  minHeight: 40,
  color: diff < 0 ? "var(--danger)" : "var(--text2)",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  borderTop: "1px solid color-mix(in srgb, var(--border) 28%, transparent)",
  fontSize: 13,
  fontWeight: 600,
});

const differenceLabelStyle: CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  color: "var(--muted)",
};

// Add-transaction (inline, inside reconcile panel)
const addTxnSectionStyle: CSSProperties = {
  display: "grid",
  gap: 12,
};

const addTxnHeaderRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
};

const addTxnHintStyle: CSSProperties = {
  margin: 0,
  fontSize: 13,
  color: "var(--muted)",
  lineHeight: "20px",
};


const addTxnFormStyle: CSSProperties = {
  display: "grid",
  gap: 8,
};






const addedListStyle: CSSProperties = {
  display: "grid",
  gap: 8,
};

const addedRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  minHeight: 44,
  padding: "0 4px 0 12px",
  borderRadius: "var(--radius-control)",
  background: "var(--surface2)",
};

const addedNameStyle: CSSProperties = {
  flex: 1,
  fontSize: 13,
  fontWeight: 500,
  color: "var(--text2)",
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
};

const addedAmtStyle: CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  fontVariantNumeric: "tabular-nums",
  flexShrink: 0,
};




// Sections




// Category breakdown






// Transactions
