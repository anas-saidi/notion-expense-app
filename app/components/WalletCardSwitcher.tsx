import { InlineRefreshStatus } from "./ui/InlineRefreshStatus";
import type { ReactNode } from "react";
import type { BudgetScope, Category, MonthlySummary } from "./app-types";
import type { ContributionStatus } from "./contribution-utils";
import { ScreenHero } from "./ui/ScreenHero";
import { CouplePlanSkeleton } from "./ui/Skeleton";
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
  jointShortfall?: { amount: number; onReview: () => void };
  feedback?: ReactNode;
  /** Bumped on each save: the jar winks once. */
  winkId?: number;
  /** Couple: tapping a partner's jar opens their contributions. */
  onOpenPartner?: (partner: "anas" | "salma") => void;
  onOpenPlan?: () => void;
  /** A one-off on the jar, e.g. a comet when money moved. */
  once?: { kind: "comet" | "burst"; id: number } | null;
  /** Balances couldn't refresh: the jar becomes "!" and tapping it retries (the reason is also in the banner). */
  refreshPending?: boolean;
  stale?: { onRetry: () => void } | null;
};

export function WalletCardSwitcher({ value, monthlySummary, monthlyLoading = false, monthlyError = false, spendingSummary = monthlySummary, spendingLoading = monthlyLoading, spendingError = monthlyError, categoryAvailableByScope, contribStatus, savedOverview, overspent: overspentProp = 0, balanceDetail, summary, jointShortfall, feedback, refreshPending = false, stale, onOpenPartner, onOpenPlan }: WalletCardSwitcherProps) {
  const online = useOnline();
  const isJoint = value === "joint";
  const available = categoryAvailableByScope?.[value];
  const jointReady = isJoint && !monthlyLoading && !monthlyError && !monthlySummary.contributionError && !!contribStatus;
  const totalDue = jointReady && contribStatus
    ? Math.round(contributionDue(contribStatus, "anas") + contributionDue(contribStatus, "salma")) : null;
  const liveOverview = jointReady && contribStatus ? couplePlanOverview(contribStatus, true) : null;
  const preview = isJoint && !liveOverview && (monthlyLoading || monthlyError || stale) ? savedOverview : null;
  const updatingSavedJoint = isJoint && !!preview && (monthlyLoading || refreshPending) && !stale && online;
  const overview = liveOverview ?? preview;
  const jointPending = isJoint && monthlyLoading && !monthlyError && !overview;
  const heroValue = isJoint ? totalDue : available != null ? Math.round(available) : null;
  const planned = spendingSummary.totalAssigned ?? 0;
  const spent = spendingSummary.totalSpent;
  const remaining = planned > 0 ? Math.round(Math.max(0, Math.min(100, 100 * (1 - spent / planned)))) : null;

  return <section className="wallet-overview-card home-finance-overview" aria-label="Wallet overview">
    <ScreenHero
      mascot={overview ? <div className="home-couple-plan" data-saved-overview={preview ? "" : undefined}>
        <CouplePlanHero overview={overview} onOpenPartner={preview ? undefined : onOpenPartner} onOpenPlan={preview ? undefined : onOpenPlan} shortfall={liveOverview ? jointShortfall : undefined} />
      </div> : jointPending ? <div className="home-couple-plan"><CouplePlanSkeleton /></div> : undefined}
      showMetric={!jointReady && !preview && !jointPending}
      label={isJoint ? "Contributions due" : "Left to spend"}
      value={heroValue}
      done={isJoint && totalDue != null && totalDue <= 0 ? "All contributed" : undefined}
      loading={monthlyLoading && heroValue == null}
      unavailable={!monthlyLoading && heroValue == null ? (isJoint ? "Contributions unavailable" : "Amount unavailable") : undefined}
      tone={heroValue != null && heroValue < 0 ? "danger" : undefined}
      summary={summary}
      supporting={!isJoint && !spendingLoading && !spendingError && remaining != null ? <span>{remaining}% of monthly budget remaining{overspentProp > 0 ? ` · ${fmt(Math.round(overspentProp))} MAD overspent` : ""}</span> : undefined}
      actions={<>
        <InlineRefreshStatus pending={isJoint ? updatingSavedJoint : refreshPending} failed={!!stale} hasFigures={heroValue != null || !!overview} conciseSavedFigures={isJoint} label="Home overview" onRetry={stale?.onRetry} />
        {!online && !stale && <p className="home-finance-status" role="status">Offline, showing the last figures.</p>}

        {balanceDetail && <div className="wallet-balance-detail">{balanceDetail}</div>}{feedback}
      </>}
    />
  </section>;
}
