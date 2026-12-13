"use client";

import { SheetCloseButton } from "./ui/SheetCloseButton";
import { SheetHeader } from "./ui/SheetLayout";

import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import type { Account, BudgetScope } from "./app-types";
import { assignableOf, scopeFromAccountLabel } from "./app-utils";
import { Money } from "./Money";
import { BottomSheet } from "./ui/BottomSheet";
import { XIcon } from "./ui/icons";
import { EmptyState } from "./ui/EmptyState";
import "./screen-components.css";
import { AccountItem } from "./ui/AccountItem";

type ManageScreenProps = {
  accounts: Account[];
  budgetScope: BudgetScope;
  onClose: () => void;
  onOpenDetails: (account: Account) => void;
  /** Desktop: list on the left, the selected account in a pane on the right (`onDetailPane` receives it). */
  wide?: boolean;
  lockBackground?: boolean;
  selectedId?: string | null;
  onDetailPane?: (pane: HTMLElement | null) => void;
};

export function ManageScreen({ accounts, budgetScope, onClose, onOpenDetails, wide = false, lockBackground = false, selectedId = null, onDetailPane }: ManageScreenProps) {
  const scopedAccounts = useMemo(
    () => accounts.filter((account) => {
      const scope = scopeFromAccountLabel(account.label);
      return scope === null || scope === budgetScope;
    }),
    [accounts, budgetScope],
  );
  const totals = useMemo(() => ({
    balance: scopedAccounts.reduce((sum, account) => sum + (account.balance ?? 0), 0),
    ready: scopedAccounts.reduce((sum, account) => sum + (assignableOf(account) ?? 0), 0),
  }), [scopedAccounts]);

  // Wide: an account is always open beside the list. Keep the last one when a Move or Add income sheet
  // clears the selection, so returning lands where the user was.
  const lastSelected = useRef<string | null>(null);
  if (selectedId) lastSelected.current = selectedId;
  useEffect(() => {
    if (!wide || scopedAccounts.length === 0 || scopedAccounts.some(a => a.id === selectedId)) return;
    onOpenDetails(scopedAccounts.find(a => a.id === lastSelected.current) ?? scopedAccounts[0]);
  }, [wide, selectedId, scopedAccounts]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <BottomSheet
      open
      onClose={onClose}
      label="Accounts"
      lockBackground={lockBackground}
      size={wide ? "account" : "standard"}
      panelStyle={sheetStyle}
      contentStyle={sheetContentStyle}
    >
    <main className="manage-screen sheet-body" data-wide={wide || undefined} style={screenStyle}>
      <div className="manage-list-pane">
      <SheetHeader style={headerStyle}>
        <h1 style={titleStyle}>Accounts</h1>
        <SheetCloseButton onClick={onClose} aria-label="Close accounts" />
      </SheetHeader>

      <section aria-label="Account totals" style={heroStyle}>
        <span style={heroLabelStyle}>Total balance</span>
        <strong style={heroAmountStyle}>
          <Money value={totals.balance} currency animated animateOnMount />
        </strong>
        <span style={readyMetricStyle(totals.ready < 0)}>
          <span>Unassigned</span>
          <strong><Money value={totals.ready} /></strong>
        </span>
      </section>

      <section aria-label="Account list" style={accountsSectionStyle}>
        {scopedAccounts.length > 0 ? (
          // Same anatomy as transaction rows elsewhere: flat, emoji, name over type,
          // the figure on the right with its secondary line beneath.
          <div className="manage-account-list" style={listStyle}>
            {scopedAccounts.map((account) => (
              <AccountItem key={account.id} label={account.label} type={account.type} balance={account.balance ?? 0}
                unassigned={assignableOf(account)} current={wide && account.id === selectedId} onOpen={() => onOpenDetails(account)} />
            ))}
          </div>
        ) : (
          <EmptyState minHeight={120}>No accounts in this wallet.</EmptyState>
        )}
      </section>
      </div>
      {wide && <section ref={onDetailPane} className="manage-detail-pane" aria-label="Selected account" />}
    </main>
    </BottomSheet>
  );
}

const screenStyle: CSSProperties = {
  width: "100%",
  margin: "0 auto",
  padding: "16px 24px calc(env(safe-area-inset-bottom, 0px) + 24px)",
  display: "grid",
  alignContent: "start",
  gap: 24,
};

const sheetStyle: CSSProperties = { borderRadius: "var(--radius-sheet) var(--radius-sheet) 0 0" };
const sheetContentStyle: CSSProperties = { overflowX: "hidden" };

const headerStyle: CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 };
const titleStyle: CSSProperties = { margin: 0, fontFamily: "var(--font-body)", fontSize: 20, lineHeight: "24px", fontWeight: 600, color: "var(--text)" };
const heroStyle: CSSProperties = { display: "grid", justifyItems: "center", gap: 8, padding: "16px 0 8px", textAlign: "center" };
const heroLabelStyle: CSSProperties = { fontSize: 13, lineHeight: "16px", fontWeight: 600, color: "var(--muted)" };
const heroAmountStyle: CSSProperties = { display: "inline-flex", justifyContent: "center", fontFamily: "var(--font-body)", fontSize: 34, lineHeight: "40px", fontWeight: 500, color: "var(--text)", whiteSpace: "nowrap" };

// Passive metadata, so plain text (not a pill); danger only when negative.
const readyMetricStyle = (negative: boolean): CSSProperties => ({
  display: "inline-flex", alignItems: "baseline", gap: 4,
  color: negative ? "var(--danger)" : "var(--text2)", fontSize: 13, lineHeight: "16px", fontWeight: 600,
});

const accountsSectionStyle: CSSProperties = { display: "grid", gap: 12 };
const listStyle: CSSProperties = { display: "grid" };

