import type { ReactNode } from "react";
import type { BudgetScope, Category, MonthlySummary } from "./app-types";
import type { ContributionStatus } from "./contribution-utils";
import { ScreenHero } from "./ui/ScreenHero";
import { Button } from "./ui/Button";
import { CouplePlanHero } from "./CouplePlanHero";
import { couplePlanOverview, type CouplePlanOverview } from "./couple-hero-model";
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
  spendingSummary?: MonthlySummary;
  spendingLoading?: boolean;
  spendingError?: boolean;
  categoryAvailableByScope?: Record<BudgetScope, number>;
  balanceByScope?: Record<BudgetScope, number>;
  contribStatus?: ContribStatus | null;
  savedOverview?: CouplePlanOverview | null;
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

export function WalletCardSwitcher({ value, monthlySummary, monthlyLoading = false, monthlyError = false, spendingSummary = monthlySummary, spendingLoading = monthlyLoading, spendingError = monthlyError, categoryAvailableByScope, contribStatus, savedOverview, overspent: overspentProp = 0, balanceDetail, summary, feedback, stale, onOpenPartner }: WalletCardSwitcherProps) {
  const online = useOnline();
  const isJoint = value === "joint";
  const available = categoryAvailableByScope?.[value];
  const jointReady = isJoint && !monthlyLoading && !monthlyError && !monthlySummary.contributionError && !!contribStatus;
  const totalDue = jointReady && contribStatus
    ? Math.round(contributionDue(contribStatus, "anas") + contributionDue(contribStatus, "salma")) : null;
  const liveOverview = jointReady && contribStatus ? couplePlanOverview(contribStatus) : null;
  const preview = isJoint && monthlyLoading && !liveOverview ? savedOverview : null;
  const overview = liveOverview ?? preview;
  const heroValue = isJoint ? totalDue : available != null ? Math.round(available) : null;
  const planned = spendingSummary.totalAssigned ?? 0;
  const spent = spendingSummary.totalSpent;
  const remaining = planned > 0 ? Math.round(Math.max(0, Math.min(100, 100 * (1 - spent / planned)))) : null;

  return <section className="wallet-overview-card home-finance-overview" aria-label="Wallet overview">
    <ScreenHero
      mascot={overview ? <div className="home-couple-plan" data-saved-overview={preview ? "" : undefined}>
        <CouplePlanHero overview={overview} onOpenPartner={preview ? undefined : onOpenPartner} />
        {preview && <p className="home-finance-status home-saved-overview-status" role="status">Showing last saved figures while updating</p>}
      </div> : undefined}
      showMetric={!jointReady && !preview}
      label={isJoint ? "Contributions due" : "Left to spend"}
      value={heroValue}
      done={isJoint && totalDue != null && totalDue <= 0 ? "All contributed" : undefined}
      loading={monthlyLoading && heroValue == null}
      unavailable={!monthlyLoading && heroValue == null ? (isJoint ? "Contributions unavailable" : "Amount unavailable") : undefined}
      tone={heroValue != null && heroValue < 0 ? "danger" : undefined}
      summary={summary}
      supporting={isJoint
        ? (!spendingLoading && !spendingError && (planned > 0 || spent > 0) ? <span className="home-phone-month-spending">{fmt(spent)} MAD spent{planned > 0 ? ` of ${fmt(planned)} MAD assigned` : ""}</span> : undefined)
        : !spendingLoading && !spendingError && remaining != null ? <span>{remaining}% of monthly budget remaining{overspentProp > 0 ? ` · ${fmt(Math.round(overspentProp))} MAD overspent` : ""}</span> : undefined}
      actions={<>
        {stale && <p className="home-finance-status" role="status">{stale.reason} <Button variant="quiet" size="compact" onClick={stale.onRetry}>Retry</Button></p>}
        {!online && <p className="home-finance-status" role="status">Offline, showing the last figures.</p>}
        {monthlyError && <p className="home-finance-status" role="status">Monthly details unavailable.</p>}
        {balanceDetail && <div className="wallet-balance-detail">{balanceDetail}</div>}{feedback}
      </>}
    />
  </section>;
}
