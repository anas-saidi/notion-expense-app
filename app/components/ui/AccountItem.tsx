import type { CSSProperties } from "react";
import { CategoryIcon } from "./CategoryIcon";
import { ChevronRightIcon } from "./icons";
import { Money } from "../Money";
import { accountIconSource } from "@/lib/category-icons";

export function AccountItem({ label, type, balance, unassigned, current, onOpen, home = false, featured = false }: {
  label: string; type?: string | null; balance: number | null; unassigned?: number | null;
  current?: boolean; onOpen: () => void; home?: boolean; featured?: boolean;
}) {
  return <button type="button" onClick={event => { event.currentTarget.focus(); onOpen(); }}
    aria-label={home ? undefined : `View ${label} details`}
    data-tone={featured ? /saving/i.test(type ?? "") ? "savings" : "checking" : undefined}
    aria-current={current ? "true" : undefined} aria-haspopup={home ? "dialog" : undefined}
    className={`tx-row transaction-row manage-account-row manage-account-row-button${home ? " home-account-card" : ""}`}>
    <CategoryIcon icon={accountIconSource(type)} size={featured ? 56 : home ? 32 : 24} />
    <span style={accountCopyStyle}>
      <span className="account-item-title" style={rowTitleStyle}>{label}</span>
      {!home && type && <span style={rowMetaStyle}>{type}</span>}
    </span>
    <span className="account-item-amount" style={amountStackStyle}>
      {balance != null
        ? <span className={home ? "home-account-value" : undefined} style={home ? undefined : balanceStyle}><Money value={balance} currency={home} subtleDecimals={home} /></span>
        : home && <span className="home-account-unavailable">Unavailable</span>}
      {!home && unassigned != null && Math.abs(unassigned) >= 0.005 && (
        <span style={readyStyle(unassigned < 0)}>Unassigned <Money value={unassigned} /></span>
      )}
    </span>
    {home && !featured && <ChevronRightIcon size={16} aria-hidden="true" />}
  </button>;
}

// Mirrors ui/TransactionRow so account rows read like every other list in the app.
const accountCopyStyle: CSSProperties = { flex: 1, minWidth: 0, display: "grid", gap: 4 };
const rowTitleStyle: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13, lineHeight: 1.2, fontWeight: 500, color: "var(--text2)" };
const rowMetaStyle: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, lineHeight: 1.2, color: "var(--muted)" };
const amountStackStyle: CSSProperties = { display: "grid", justifyItems: "end", gap: 4, flexShrink: 0, whiteSpace: "nowrap" };
const balanceStyle: CSSProperties = { fontSize: 15, lineHeight: 1, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "var(--text2)" };
const readyStyle = (negative: boolean): CSSProperties => ({ fontSize: 12, lineHeight: 1, color: negative ? "var(--danger)" : "var(--muted)" });
