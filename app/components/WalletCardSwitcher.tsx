import type { ReactNode } from "react";
import type { BudgetScope, Category, MonthlySummary } from "./app-types";
import type { ContributionStatus } from "./contribution-utils";
import { ScreenHero } from "./ui/ScreenHero";
import { Button } from "./ui/Button";
import { fmt } from "./app-utils";
import { contributionDue } from "./contribution-utils";
import { useOnline } from "./useOnline";

export type ContribStatus = ContributionStatus;

type WalletCardSwitcherProps = {
  value: BudgetScope;
  /** Who is signed in: in Couple the hero number is what they still have to contribute. */
  personalScope?: Exclude<BudgetScope, "joint">;
  monthlySummary: MonthlySummary;
  monthlyLoading?: boolean;
  monthlyError?: boolean;
  categoryAvailableByScope?: Record<BudgetScope, number>;
  balanceByScope?: Record<BudgetScope, number>;
  contribStatus?: ContribStatus | null;
  /** For the pool's top spending categories, shown inside it when tapped. */
  categories?: Category[];
  /** Money spent beyond what categories had (Available below zero), this month only. */
  overspent?: number;
  /** Account obligations displayed directly beneath its balance. */
  balanceDetail?: ReactNode;
  summary?: ReactNode;
  feedback?: ReactNode;
  /** Bumped on each save: the jar winks once. */
  winkId?: number;
  /** Couple: tapping a partner's jar opens their contributions. */
  onOpenPartner?: (partner: "anas" | "salma") => void;
  /** A one-off on the jar, e.g. a comet when money moved. */
  once?: { kind: "comet" | "burst"; id: number } | null;
  /** Balances couldn't refresh: the jar becomes "!" and tapping it retries (the reason is also in the banner). */
  stale?: { reason: string; onRetry: () => void } | null;
};

export function WalletCardSwitcher({ value, monthlySummary, monthlyLoading = false, monthlyError = false, categoryAvailableByScope, contribStatus, overspent: overspentProp = 0, balanceDetail, summary, feedback, stale, onOpenPartner }: WalletCardSwitcherProps) {
  const online = useOnline();
  const isJoint = value === "joint";
  const available = categoryAvailableByScope?.[value];
  const totalDue = isJoint && contribStatus && !monthlySummary.contributionError
    ? Math.round(contributionDue(contribStatus, "anas") + contributionDue(contribStatus, "salma")) : null;
  const heroValue = isJoint ? totalDue : available != null ? Math.round(available) : null;
  const planned = monthlySummary?.totalAssigned ?? 0;
  const spent = monthlySummary?.totalSpent ?? 0;
  const remaining = planned > 0 ? Math.round(Math.max(0, Math.min(100, 100 * (1 - spent / planned)))) : null;

  return <section className="wallet-overview-card home-finance-overview" aria-label="Wallet overview">
    <ScreenHero
      label={isJoint ? "Contributions due" : "Left to spend"}
      value={heroValue}
      done={isJoint && totalDue != null && totalDue <= 0 ? "All contributed" : undefined}
      loading={monthlyLoading && heroValue == null}
      unavailable={!monthlyLoading && heroValue == null ? (isJoint ? "Contributions unavailable" : "Amount unavailable") : undefined}
      tone={heroValue != null && heroValue < 0 ? "danger" : undefined}
      summary={summary}
      supporting={!monthlyLoading && !monthlyError && remaining != null ? <span>{remaining}% of monthly budget remaining{overspentProp > 0 ? ` · ${fmt(Math.round(overspentProp))} MAD overspent` : ""}</span> : undefined}
      actions={<>
        {stale && <p className="home-finance-status" role="status">{stale.reason} <Button variant="quiet" size="compact" onClick={stale.onRetry}>Retry</Button></p>}
        {!online && <p className="home-finance-status" role="status">Offline, showing the last figures.</p>}
        {monthlyError && <p className="home-finance-status" role="status">Monthly details unavailable.</p>}
        {isJoint && contribStatus && !monthlySummary.contributionError && onOpenPartner && <div className="home-partner-actions" aria-label="Partner contributions">
          {(["anas", "salma"] as const).map(partner => {
            const due = Math.round(contributionDue(contribStatus, partner));
            const name = partner === "anas" ? "Anas" : "Salma";
            return <button key={partner} type="button" onClick={() => onOpenPartner(partner)} aria-label={`${name}: ${due > 0 ? `${fmt(due)} MAD left to contribute` : "contributed in full"}. Open contributions`}><span>{name}</span><span>{due > 0 ? `${fmt(due)} MAD due` : "Contributed"}</span></button>;
          })}
        </div>}
        {balanceDetail && <div className="wallet-balance-detail">{balanceDetail}</div>}{feedback}
      </>}
    />
  </section>;
}
